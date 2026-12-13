// AI endpoints: academic risk prediction, attendance pattern detection and
// fee voucher OCR. All results are advisory; nothing here changes grades,
// attendance or voucher records other than storing the OCR reading.

const express = require("express");
const mongoose = require("mongoose");
const FeeVoucher = require("../models/feeVoucher");
const { authenticateAdmin, authenticateAdminOrTeacher } = require("../middleware/auth");
const { getStudentInsight, getClassInsights, getAttendanceAlerts, RULES } = require("../services/aiAnalytics");
const { extractVoucherDetails, OCR_MODEL } = require("../services/voucherOcr");

const router = express.Router();
const isId = (id) => mongoose.Types.ObjectId.isValid(id);

// Status of the AI features (useful for checking the deployment)
router.get("/status", authenticateAdminOrTeacher, (req, res) => {
  res.json({
    riskPrediction: true,
    attendancePatterns: true,
    voucherOcr: Boolean(process.env.GROQ_API_KEY),
    ocrModel: OCR_MODEL,
    rules: RULES,
  });
});

// Risk + attendance insight for one student
router.get("/student-risk/:studentId", authenticateAdminOrTeacher, async (req, res) => {
  try {
    if (!isId(req.params.studentId)) return res.status(400).json({ message: "Invalid student id" });
    const insight = await getStudentInsight(req.params.studentId);
    if (!insight) return res.status(404).json({ message: "Student not found" });
    res.json(insight);
  } catch (error) {
    console.error("AI student risk error:", error);
    res.status(500).json({ message: "Could not calculate student risk" });
  }
});

// Risk + attendance insights for every student in a class, highest risk first
router.get("/class-insights/:classId", authenticateAdminOrTeacher, async (req, res) => {
  try {
    if (!isId(req.params.classId)) return res.status(400).json({ message: "Invalid class id" });
    res.json(await getClassInsights(req.params.classId));
  } catch (error) {
    console.error("AI class insights error:", error);
    res.status(500).json({ message: "Could not calculate class insights" });
  }
});

// Students with attendance problems (optionally one class: ?classId=...)
router.get("/attendance-alerts", authenticateAdminOrTeacher, async (req, res) => {
  try {
    const { classId } = req.query;
    if (classId && !isId(classId)) return res.status(400).json({ message: "Invalid class id" });
    res.json(await getAttendanceAlerts(classId));
  } catch (error) {
    console.error("AI attendance alerts error:", error);
    res.status(500).json({ message: "Could not detect attendance patterns" });
  }
});

// Admin: (re)run OCR on an uploaded voucher
router.post("/vouchers/:voucherId/ocr", authenticateAdmin, async (req, res) => {
  try {
    if (!isId(req.params.voucherId)) return res.status(400).json({ message: "Invalid voucher id" });
    const voucher = await FeeVoucher.findById(req.params.voucherId);
    if (!voucher) return res.status(404).json({ message: "Voucher not found" });

    const ocr = await extractVoucherDetails({ url: voucher.imageUrl });
    voucher.ocr = ocr;
    await voucher.save();
    res.json({ message: ocr.status === "completed" ? "Voucher scanned" : "Voucher could not be scanned", ocr });
  } catch (error) {
    console.error("AI voucher OCR error:", error);
    res.status(500).json({ message: "Could not scan voucher" });
  }
});

module.exports = router;
