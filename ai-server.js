// ai-server.js
// Chạy: node ai-server.js
// Trước đó: npm install express cors jimp

const express = require("express");
const cors = require("cors");
const Jimp = require("jimp");

const app = express();

app.use(cors());
app.use(express.json({ limit: "20mb" }));

// Helper: dataURL (data:image/png;base64,...) -> Buffer
function dataUrlToBuffer(dataUrl) {
  const match = dataUrl.match(/^data:(image\/\w+);base64,(.+)$/);
  if (!match) {
    throw new Error("Không phải dataURL hợp lệ.");
  }
  const base64 = match[2];
  return Buffer.from(base64, "base64");
}

// Xóa nền trắng: pixel nào đủ sáng (gần trắng) thì alpha = 0
async function removeWhiteBackground(buffer, threshold = 240) {
  const image = await Jimp.read(buffer);
  const { data, width, height } = image.bitmap;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Nếu cả 3 kênh đều lớn hơn threshold → coi là nền trắng
    if (r >= threshold && g >= threshold && b >= threshold) {
      data[i + 3] = 0; // alpha = 0 (trong suốt)
    }
  }

  return image;
}

// Health check
app.get("/", (req, res) => {
  res.json({ ok: true, message: "WebStudio AI server đang chạy." });
});

// API xóa nền trắng
app.post("/api/remove-bg", async (req, res) => {
  try {
    const { image } = req.body || {};
    if (!image) {
      return res.status(400).json({ error: "Thiếu trường image trong body." });
    }

    // 1. dataURL -> Buffer
    const buffer = dataUrlToBuffer(image);
    console.log("Nhận ảnh từ client, size =", buffer.length);

    // 2. Xóa nền trắng
    const processed = await removeWhiteBackground(buffer, 240);
    //  -> muốn xóa mạnh tay hơn thì giảm 240 xuống 230 / 220

    // 3. Buffer PNG -> dataURL
    const outBuffer = await processed.getBufferAsync(Jimp.MIME_PNG);
    const outBase64 = outBuffer.toString("base64");
    const outDataUrl = `data:image/png;base64,${outBase64}`;

    return res.json({ image: outDataUrl });
  } catch (err) {
    console.error("Lỗi AI:", err);
    return res
      .status(500)
      .json({ error: "Lỗi server AI.", details: String(err) });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log("WebStudio AI server lắng nghe tại http://localhost:" + PORT);
});
