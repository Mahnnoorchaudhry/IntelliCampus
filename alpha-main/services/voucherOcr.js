// AI Function 3 - Fee Voucher OCR
// Reads an uploaded bank receipt image with a Groq vision model and extracts
// the transaction ID, date and amount. The result is advisory only: the
// administrator still compares it with the image and makes the final decision.

const Groq = require("groq-sdk");

const OCR_MODEL = process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b";

let client = null;
function getClient() {
  if (!process.env.GROQ_API_KEY) return null;
  if (!client) client = new Groq({ apiKey: process.env.GROQ_API_KEY });
  return client;
}

const PROMPT = `You are reading a photo of a bank or school fee payment receipt (fee voucher).
Extract the fields below exactly as printed. Do not guess: if a field is not visible or not readable, use null.

Return ONLY a JSON object with these keys:
{
  "isFeeVoucher": boolean,          // false if the image is not a payment receipt/voucher
  "transactionId": string|null,     // transaction / reference / receipt / challan number
  "transactionDate": string|null,   // payment date as YYYY-MM-DD
  "amount": number|null,            // total amount paid, digits only (8500.00 -> 8500)
  "currency": string|null,          // e.g. "PKR"
  "bankName": string|null,
  "payerName": string|null,         // student or depositor name, if printed
  "confidence": "high"|"medium"|"low", // how clearly the key fields could be read
  "notes": string|null              // short note on anything unclear, otherwise null
}`;

function cleanString(v) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.toLowerCase() !== "null" ? t.slice(0, 200) : null;
}

function cleanAmount(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/[^0-9.]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function cleanDate(v) {
  const s = cleanString(v);
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// The model's reply should be pure JSON, but strip code fences or stray
// reasoning text if a model adds them.
function parseJson(text) {
  const cleaned = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("Model did not return JSON");
  return JSON.parse(cleaned.slice(start, end + 1));
}

/**
 * Extract voucher details from an image.
 * @param {{ buffer?: Buffer, mimeType?: string, url?: string }} image
 * @returns {Promise<object>} fields to store in FeeVoucher.ocr
 */
async function extractVoucherDetails({ buffer, mimeType, url }) {
  const groq = getClient();
  if (!groq) {
    return { status: "skipped", error: "GROQ_API_KEY is not set", processedAt: new Date() };
  }

  const imageUrl = buffer
    ? `data:${mimeType || "image/jpeg"};base64,${buffer.toString("base64")}`
    : url;
  if (!imageUrl) throw new Error("No image provided for OCR");

  try {
    const completion = await groq.chat.completions.create({
      model: OCR_MODEL,
      temperature: 0,
      max_completion_tokens: 600,
      reasoning_effort: "none", // plain extraction; no step-by-step reasoning needed
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            { type: "image_url", image_url: { url: imageUrl } },
          ],
        },
      ],
    });

    const data = parseJson(completion.choices?.[0]?.message?.content);
    const confidence = ["high", "medium", "low"].includes(data.confidence) ? data.confidence : "low";

    return {
      status: "completed",
      isFeeVoucher: data.isFeeVoucher !== false,
      transactionId: cleanString(data.transactionId),
      transactionDate: cleanDate(data.transactionDate),
      amount: cleanAmount(data.amount),
      currency: cleanString(data.currency),
      bankName: cleanString(data.bankName),
      payerName: cleanString(data.payerName),
      confidence,
      notes: cleanString(data.notes),
      model: OCR_MODEL,
      error: null,
      processedAt: new Date(),
    };
  } catch (error) {
    console.error("Voucher OCR failed:", error.message);
    return {
      status: "failed",
      error: error.message.slice(0, 300),
      model: OCR_MODEL,
      processedAt: new Date(),
    };
  }
}

module.exports = { extractVoucherDetails, OCR_MODEL };
