const mongoose = require('mongoose');

const feeVoucherSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
  },
  studentId: {
    type: String,
    required: true,
    trim: true,
  },
  specialStudentId: {
    type: String,
    required: true,
    trim: true,
  },
  newId: {
    type: String,
    required: true,
    trim: true,
  },
  imageUrl: {
    type: String,
    required: true,
    trim: true,
  },
  publicId: {
    type: String,
    required: true,
    trim: true,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
  // AI (OCR) reading of the voucher image. Advisory only: the admin verifies it.
  ocr: {
    status: { type: String, enum: ['pending', 'completed', 'failed', 'skipped'], default: 'pending' },
    isFeeVoucher: Boolean,
    transactionId: String,
    transactionDate: Date,
    amount: Number,
    currency: String,
    bankName: String,
    payerName: String,
    confidence: { type: String, enum: ['high', 'medium', 'low'] },
    notes: String,
    model: String,
    error: String,
    processedAt: Date,
  },
});

module.exports = mongoose.model('FeeVoucher', feeVoucherSchema);