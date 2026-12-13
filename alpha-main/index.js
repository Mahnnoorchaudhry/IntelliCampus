const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const http = require("http");

// Load environment variables FIRST, before importing any routes
dotenv.config();

const cors = require("cors");
const cloudinary = require("cloudinary");
const multer = require("multer");

// Import all route files (AFTER dotenv.config())
const adminRoutes = require("./routes/admin.js");
const classRoutes = require("./routes/classes.js");
const teacherRoutes = require("./routes/teacher.js");
const studentRoutes = require("./routes/student.js");
const announcementRoutes = require("./routes/announcements.js");
const feeVoucherRoutes = require("./routes/feeVouchers.js");
const classQuestionRoutes = require("./routes/classQuestions.js");
const profileRoutes = require("./routes/profile.js");
const subjectRoutes = require("./routes/subjects.js");
const gradeRoutes = require("./routes/grades.js");
const postRoutes = require("./routes/posts.js");
const assignmentRoutes = require("./routes/assignments.js");
const attendanceRoutes = require("./routes/attendance.js");
const passwordResetRoutes = require("./routes/passwordReset.js");
const aiRoutes = require("./routes/ai.js");

const socketService = require("./services/socketService.js");
const { CloudinaryStorage } = require("multer-storage-cloudinary");

// Import models
const AppConfig = require("./models/appConfig");

const app = express();
const server = http.createServer(app);

// CORS configuration - Allow all origins for now
app.use(cors({ 
  origin: '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body parser middleware - simplified to avoid parsing errors
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.text());
app.use(express.raw());

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Storage configuration for profile images
const profileStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: "profiles",
    allowed_formats: ["jpg", "jpeg", "png"],
  },
});



// Storage configuration for announcement images
const announcementStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: "announcements",
    allowed_formats: ["jpg", "jpeg", "png"],
  },
});

const uploadProfile = multer({ storage: profileStorage });

const uploadAnnouncement = multer({ storage: announcementStorage });

// Health check endpoint
app.get("/", (req, res) => {
  res.json({ 
    status: "ok", 
    message: "Alpha Education API is running",
    timestamp: new Date().toISOString()
  });
});

app.get("/api", (req, res) => {
  res.json({ 
    status: "ok", 
    message: "API endpoints are available",
    version: "1.0.0"
  });
});

// Use routes with specific prefixes
app.use("/api/admin", adminRoutes);
app.use("/api/teacher", teacherRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/fee-vouchers", feeVoucherRoutes);
app.use("/api/class-questions", classQuestionRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/grades", gradeRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/password-reset", passwordResetRoutes);
app.use("/api/ai", aiRoutes);


// Public app configuration endpoint (no authentication required)
app.get("/api/app-config", async (req, res) => {
  try {
    const config = await AppConfig.getConfig();
    res.status(200).json({ 
      success: true,
      config: {
        collegeName: config.collegeName,
        logoUrl: config.logoUrl,
        phoneNumber: config.phoneNumber,
      }
    });
  } catch (error) {
    console.error('Error fetching app config:', error);
    res.status(200).json({ 
      success: true,
      config: {
        collegeName: 'Alpha Education',
        logoUrl: '',
        phoneNumber: ''
      }
    });
  }
});

// Manual cleanup endpoint (for testing)
app.post("/api/cleanup-unverified", async (req, res) => {
  try {
    console.log('🧹 Manual cleanup requested via API');
    const result = await cleanupUnverifiedAccounts();
    res.status(200).json({ 
      success: true,
      message: "Cleanup completed successfully",
      result: result
    });
  } catch (error) {
    console.error('Manual cleanup failed:', error);
    res.status(500).json({ 
      success: false,
      message: "Cleanup failed",
      error: error.message 
    });
  }
});

// Get cleanup status endpoint
app.get("/api/cleanup-status", async (req, res) => {
  try {
    const now = new Date();
    const currentHour = now.getHours();
    const isAfter5AM = currentHour >= 5;
    
    // Calculate next cleanup times
    const nextHourlyCleanup = new Date(now);
    nextHourlyCleanup.setHours(nextHourlyCleanup.getHours() + 1, 0, 0, 0);
    
    const next5AMCleanup = new Date(now);
    if (currentHour >= 5) {
      next5AMCleanup.setDate(next5AMCleanup.getDate() + 1);
    }
    next5AMCleanup.setHours(5, 0, 0, 0);
    
    res.status(200).json({
      success: true,
      status: {
        currentTime: now.toLocaleString(),
        currentHour: currentHour,
        isAfter5AM: isAfter5AM,
        nextHourlyCleanup: nextHourlyCleanup.toLocaleString(),
        next5AMCleanup: next5AMCleanup.toLocaleString(),
        timezone: "Asia/Karachi",
        cleanupRules: {
          "12_hour_rule": "Unverified accounts older than 12 hours are deleted",
          "5am_rule": "After 5:00 AM, unverified accounts created before 5:00 AM today are also deleted"
        }
      }
    });
  } catch (error) {
    console.error('Error getting cleanup status:', error);
    res.status(500).json({
      success: false,
      message: "Failed to get cleanup status",
      error: error.message
    });
  }
});

// Image upload endpoints
app.post("/api/upload-profile", uploadProfile.single("image"), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image uploaded" });
    }
    res.status(200).json({ 
      message: "Image uploaded successfully",
      imageUrl: req.file.path 
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});



// Upload multiple images for announcements
app.post("/api/upload-announcement-images", uploadAnnouncement.array("images", 5), (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: "No images uploaded" });
    }
    
    const imageUrls = req.files.map(file => file.path);
    
    res.status(200).json({ 
      message: "Images uploaded successfully",
      imageUrls: imageUrls
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  console.error('Stack:', err.stack);
  
  if (err.message === 'Invalid JSON') {
    return res.status(400).json({ 
      error: 'Invalid JSON format in request body',
      message: err.message 
    });
  }
  
  res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: err.message
  });
});

// Import cleanup scheduler
const { startScheduledCleanup, cleanupUnverifiedAccounts } = require("./scripts/cleanupUnverifiedAccounts");

function printRoutes(app) {
  console.log('Registered routes:');
  if (!app._router || !app._router.stack) {
    console.log('Router not initialized yet');
    return;
  }
  app._router.stack.forEach((middleware) => {
    if (middleware.route) { // routes registered directly on the app
      console.log(middleware.route.path, middleware.route.methods);
    } else if (middleware.name === 'router') { // router middleware 
      middleware.handle.stack.forEach((handler) => {
        if (handler.route) {
          console.log(handler.route.path, handler.route.methods);
        }
      });
    }
  });
}

mongoose
  .connect(process.env.MONGO_URL)
  .then(() => {
    // Initialize Socket.IO service
    socketService.initialize(server);
    
    server.listen(process.env.PORT || 5000, () => {
      console.log(`🚀 Server is running on port ${process.env.PORT || 5000}`);
      console.log(`🔌 WebSocket service ready on port ${process.env.PORT || 5000}`);
      
      // Print registered routes after server starts
      printRoutes(app);
      
      // Start the cleanup scheduler
      console.log('Starting cleanup scheduler...');
      startScheduledCleanup().catch(error => {
        console.error('Failed to start cleanup scheduler:', error);
      });
    });
  })
  .catch((err) => {
    console.log(err);
  });