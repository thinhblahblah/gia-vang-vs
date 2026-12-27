
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Chỉ hỗ trợ POST" });
  }

  if (req.headers["x-post-secret"] !== process.env.POST_SECRET) {
    return res.status(401).json({ error: "Mã xác nhận không đúng" });
  }

  try {
    const { image, caption } = req.body || {};

    if (!image || typeof image !== "string") {
      return res.status(400).json({ error: "Chưa có ảnh" });
    }

    const match = image.match(
      /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/
    );

    if (!match) {
      return res.status(400).json({ error: "Định dạng ảnh không hợp lệ" });
    }

    const mime = match[1];
    const buffer = Buffer.from(match[2], "base64");

    if (buffer.length > 3 * 1024 * 1024) {
      return res.status(413).json({ error: "Ảnh vượt quá 3MB" });
    }

    const version = process.env.META_GRAPH_VERSION || "v27.0";
    const pageId = process.env.META_PAGE_ID;
    const token = process.env.META_PAGE_ACCESS_TOKEN;

    if (!pageId || !token) {
      return res.status(500).json({
        error: "Thiếu cấu hình Page ID hoặc Access Token"
      });
    }

    // BƯỚC 1: Upload ảnh, chưa xuất bản
    const uploadForm = new FormData();

    uploadForm.append(
      "source",
      new Blob([buffer], { type: mime }),
      mime === "image/png" ? "bang-gia.png" : "bang-gia.jpg"
    );

    uploadForm.append("published", "false");
    uploadForm.append("access_token", token);

    const uploadResponse = await fetch(
      `https://graph.facebook.com/${version}/${pageId}/photos`,
      {
        method: "POST",
        body: uploadForm
      }
    );

    const uploadResult = await uploadResponse.json();

    if (!uploadResponse.ok || uploadResult.error || !uploadResult.id) {
      return res.status(502).json({
        step: "upload_photo",
        error: uploadResult.error?.message || "Không tải được ảnh lên Facebook"
      });
    }

    // BƯỚC 2: Tạo bài viết trên tường Page, gắn ảnh
    const postForm = new FormData();

    postForm.append("message", caption || "Bảng giá vàng Văn Sang");
    postForm.append(
      "attached_media[0]",
      JSON.stringify({ media_fbid: uploadResult.id })
    );
    postForm.append("published", "true");
    postForm.append("access_token", token);

    const postResponse = await fetch(
      `https://graph.facebook.com/${version}/${pageId}/feed`,
      {
        method: "POST",
        body: postForm
      }
    );

    const postResult = await postResponse.json();

    if (!postResponse.ok || postResult.error || !postResult.id) {
  return res.status(502).json({
    step: "publish_feed",
    photo_id: uploadResult.id,
    message_sent: caption || null,
    photo_uploaded: true,
    facebook_error: postResult
  });
}

    return res.status(200).json({
      success: true,
      message: "Đăng bài kèm ảnh thành công",
      post_id: postResult.id,
      photo_id: uploadResult.id
    });

  } catch (error) {
    return res.status(500).json({
      error: "Lỗi máy chủ khi đăng bài"
    });
  }
}
