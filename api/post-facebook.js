
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Kiểm tra mã xác nhận đăng bài
  if (req.headers["x-post-secret"] !== process.env.POST_SECRET) {
    return res.status(401).json({ error: "Mã xác nhận không đúng" });
  }

  try {
    const { image, caption } = req.body || {};

    if (!image || typeof image !== "string") {
      return res.status(400).json({ error: "Thiếu ảnh" });
    }

    const match = image.match(
      /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/
    );

    if (!match) {
      return res.status(400).json({ error: "Ảnh không hợp lệ" });
    }

    const mime = match[1];
    const buffer = Buffer.from(match[2], "base64");

    if (buffer.length > 3 * 1024 * 1024) {
      return res.status(413).json({
        error: "Ảnh quá lớn, hãy giảm dung lượng ảnh"
      });
    }

    const form = new FormData();

    form.append(
      "source",
      new Blob([buffer], { type: mime }),
      mime === "image/png" ? "bang-gia.png" : "bang-gia.jpg"
    );

    form.append("caption", caption || "Bảng giá vàng Văn Sang");
    form.append("published", "true");
    form.append("access_token", process.env.META_PAGE_ACCESS_TOKEN);

    const version = process.env.META_GRAPH_VERSION || "v27.0";
    const pageId = process.env.META_PAGE_ID;

    const fbResponse = await fetch(
      `https://graph.facebook.com/${version}/${pageId}/photos`,
      {
        method: "POST",
        body: form
      }
    );

    const result = await fbResponse.json();

    if (!fbResponse.ok || result.error) {
      return res.status(502).json({
        error: result.error?.message || "Facebook từ chối đăng ảnh"
      });
    }

    return res.status(200).json({
      success: true,
      photo_id: result.id,
      post_id: result.post_id || null
    });

  } catch (error) {
    return res.status(500).json({
      error: "Lỗi máy chủ: " + error.message
    });
  }
}
