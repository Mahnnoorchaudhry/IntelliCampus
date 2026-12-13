// AI Function 1 - Student Performance (academic risk) Prediction
// AI Function 2 - Attendance Pattern Detection
//
// Both are transparent scoring rules, so a teacher can see exactly why a
// student was flagged. They only produce warnings; they never change grades
// or attendance records.
//
// The SRS describes these features but does not define a formula. The rules and
// thresholds below are this project's definition; adjust them here if needed.
// Assignment completion is not used: the system does not record which student
// submitted which assignment, only a total count per assignment.

const mongoose = require("mongoose");
const Grade = require("../models/grade");
const Attendance = require("../models/attendance");
const Student = require("../models/student");

// --- Tunable thresholds -------------------------------------------------------
const RULES = {
  attendanceWindowDays: 90,  // how far back attendance is analysed
  recentWindowDays: 14,      // "recent" attendance window
  chronicRate: 90,           // below 90% attendance = chronic absenteeism (missing 10%+)
  watchRate: 95,             // below 95% = keep an eye on it
  streakAlert: 3,            // 3+ absences in a row
  weekdayMinAbsences: 3,     // a weekday with 3+ absences ...
  weekdayShare: 0.5,         // ... that is at least half of all absences
  passPercentage: 40,        // subject below this = failing
  safeAverage: 70,           // exam average at or above this adds no academic risk
  dangerAverage: 30,         // exam average at or below this = maximum academic risk
  decliningDrop: 10,         // latest exam this many points below the previous one
  weights: { academic: 0.6, attendance: 0.4 },
  levels: { high: 60, medium: 35 }, // risk score cut-offs
};

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const round1 = (x) => Math.round(x * 10) / 10;

// --- Attendance pattern detection --------------------------------------------
function analyzeAttendance(records, now = new Date()) {
  // Holidays/events ("H") are not school days for this purpose.
  const days = records
    .filter((r) => r.status === "P" || r.status === "A")
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const total = days.length;
  if (total === 0) {
    return { hasData: false, level: "none", flags: [], total: 0 };
  }

  const absences = days.filter((d) => d.status === "A");
  const present = total - absences.length;
  const rate = (present / total) * 100;

  const recentFrom = new Date(now.getTime() - RULES.recentWindowDays * 86400000);
  const recent = days.filter((d) => new Date(d.date) >= recentFrom);
  const recentRate = recent.length
    ? (recent.filter((d) => d.status === "P").length / recent.length) * 100
    : null;

  let longestStreak = 0;
  let run = 0;
  for (const d of days) {
    run = d.status === "A" ? run + 1 : 0;
    longestStreak = Math.max(longestStreak, run);
  }
  let currentStreak = 0;
  for (let i = days.length - 1; i >= 0 && days[i].status === "A"; i--) currentStreak++;

  const byWeekday = {};
  for (const a of absences) {
    const name = DAY_NAMES[new Date(a.date).getDay()];
    byWeekday[name] = (byWeekday[name] || 0) + 1;
  }
  const [topDay, topCount] = Object.entries(byWeekday).sort((a, b) => b[1] - a[1])[0] || [];

  const flags = [];
  if (rate < RULES.chronicRate) {
    flags.push({ type: "chronic", message: `Attendance is ${round1(rate)}% (below ${RULES.chronicRate}%) - chronic absenteeism` });
  } else if (rate < RULES.watchRate) {
    flags.push({ type: "low", message: `Attendance is ${round1(rate)}% (below ${RULES.watchRate}%)` });
  }
  if (currentStreak >= RULES.streakAlert) {
    flags.push({ type: "streak", message: `Absent for the last ${currentStreak} school days in a row` });
  } else if (longestStreak >= RULES.streakAlert) {
    flags.push({ type: "streak", message: `Was absent ${longestStreak} days in a row` });
  }
  if (topCount >= RULES.weekdayMinAbsences && topCount / absences.length >= RULES.weekdayShare) {
    flags.push({ type: "weekday", message: `Often absent on ${topDay}s (${topCount} of ${absences.length} absences)` });
  }
  if (recentRate !== null && recent.length >= 5 && recentRate < rate - 10) {
    flags.push({ type: "declining", message: `Attendance dropped to ${round1(recentRate)}% in the last ${RULES.recentWindowDays} days` });
  }

  let level = "none";
  if (rate < RULES.chronicRate || currentStreak >= RULES.streakAlert) level = "chronic";
  else if (flags.length > 0) level = "watch";

  return {
    hasData: true,
    level,
    flags,
    total,
    present,
    absent: absences.length,
    rate: round1(rate),
    recentRate: recentRate === null ? null : round1(recentRate),
    longestStreak,
    currentStreak,
    absencesByWeekday: byWeekday,
  };
}

// --- Academic performance -----------------------------------------------------
function examAverage(grade) {
  const subjects = grade.subjects || [];
  if (!subjects.length) return null;
  const sum = subjects.reduce((s, x) => s + (Number(x.percentage) || 0), 0);
  return sum / subjects.length;
}

function analyzeGrades(grades) {
  const exams = grades
    .map((g) => ({ examId: g.examId, date: g.examDate, average: examAverage(g), subjects: g.subjects || [] }))
    .filter((e) => e.average !== null)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (!exams.length) return { hasData: false, flags: [] };

  const overall = exams.reduce((s, e) => s + e.average, 0) / exams.length;
  const latest = exams[exams.length - 1];
  const previous = exams.length > 1 ? exams[exams.length - 2] : null;
  const trend = previous ? latest.average - previous.average : null;
  const failingSubjects = latest.subjects
    .filter((s) => Number(s.percentage) < RULES.passPercentage)
    .map((s) => s.subject);

  const flags = [];
  if (overall < RULES.safeAverage) flags.push({ type: "average", message: `Average exam score is ${round1(overall)}%` });
  if (failingSubjects.length) flags.push({ type: "failing", message: `Below ${RULES.passPercentage}% in ${failingSubjects.join(", ")} (latest exam)` });
  if (trend !== null && trend <= -RULES.decliningDrop) flags.push({ type: "declining", message: `Scores fell ${round1(-trend)} points since the previous exam` });

  return {
    hasData: true,
    flags,
    examsCount: exams.length,
    averagePercentage: round1(overall),
    latestExam: { examId: latest.examId, date: latest.date, average: round1(latest.average) },
    trend: trend === null ? null : round1(trend),
    failingSubjects,
  };
}

// --- Combined risk ------------------------------------------------------------
function computeRisk(academic, attendance) {
  let academicRisk = null;
  if (academic.hasData) {
    const span = RULES.safeAverage - RULES.dangerAverage;
    academicRisk = clamp01((RULES.safeAverage - academic.averagePercentage) / span) * 100;
    if (academic.trend !== null && academic.trend <= -RULES.decliningDrop) academicRisk += 15;
    academicRisk += Math.min(academic.failingSubjects.length * 10, 30);
    academicRisk = Math.min(academicRisk, 100);
  }

  let attendanceRisk = null;
  if (attendance.hasData) {
    // 95%+ attendance adds no risk; 70% or less is maximum risk.
    attendanceRisk = clamp01((RULES.watchRate - attendance.rate) / 25) * 100;
    if (attendance.currentStreak >= RULES.streakAlert) attendanceRisk += 15;
    attendanceRisk = Math.min(attendanceRisk, 100);
  }

  let score = null;
  if (academicRisk !== null && attendanceRisk !== null) {
    score = academicRisk * RULES.weights.academic + attendanceRisk * RULES.weights.attendance;
  } else if (academicRisk !== null) {
    score = academicRisk;
  } else if (attendanceRisk !== null) {
    score = attendanceRisk;
  }

  let level = "unknown";
  if (score !== null) {
    level = score >= RULES.levels.high ? "high" : score >= RULES.levels.medium ? "medium" : "low";
  }

  const reasons = [...academic.flags, ...attendance.flags].map((f) => f.message);
  return {
    level, // "high" | "medium" | "low" | "unknown" (no data yet)
    score: score === null ? null : Math.round(score),
    academicRisk: academicRisk === null ? null : Math.round(academicRisk),
    attendanceRisk: attendanceRisk === null ? null : Math.round(attendanceRisk),
    reasons,
    basedOn: {
      grades: academic.hasData,
      attendance: attendance.hasData,
      assignments: false, // not tracked per student in this system
    },
  };
}

// --- Data loading -------------------------------------------------------------
async function loadData(studentIds) {
  const since = new Date(Date.now() - RULES.attendanceWindowDays * 86400000);
  const ids = studentIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const [grades, attendance] = await Promise.all([
    Grade.find({ student: { $in: ids } }).lean(),
    Attendance.find({ studentId: { $in: ids }, date: { $gte: since } }).lean(),
  ]);
  const group = (rows, key) => {
    const m = new Map();
    for (const r of rows) {
      const k = String(r[key]);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return m;
  };
  return { gradesBy: group(grades, "student"), attendanceBy: group(attendance, "studentId") };
}

function buildInsight(student, gradesBy, attendanceBy) {
  const id = String(student._id);
  const academic = analyzeGrades(gradesBy.get(id) || []);
  const attendance = analyzeAttendance(attendanceBy.get(id) || []);
  return {
    student: {
      _id: student._id,
      fullname: student.fullname,
      studentId: student.studentId,
      rollNumber: student.rollNumber,
      className: student.className,
      section: student.section,
      profilePicture: student.profilePicture,
    },
    risk: computeRisk(academic, attendance),
    academic,
    attendance,
  };
}

const RISK_ORDER = { high: 0, medium: 1, low: 2, unknown: 3 };
const ATT_ORDER = { chronic: 0, watch: 1, none: 2 };

async function getStudentInsight(studentId) {
  const student = await Student.findById(studentId).lean();
  if (!student) return null;
  const { gradesBy, attendanceBy } = await loadData([student._id]);
  return { ...buildInsight(student, gradesBy, attendanceBy), generatedAt: new Date() };
}

async function getClassInsights(classId) {
  const students = await Student.find({ class: classId, isActive: { $ne: false } }).lean();
  const { gradesBy, attendanceBy } = await loadData(students.map((s) => s._id));
  const insights = students
    .map((s) => buildInsight(s, gradesBy, attendanceBy))
    .sort((a, b) => RISK_ORDER[a.risk.level] - RISK_ORDER[b.risk.level] || (b.risk.score || 0) - (a.risk.score || 0));

  const summary = { total: insights.length, high: 0, medium: 0, low: 0, unknown: 0, chronicAbsentees: 0 };
  for (const i of insights) {
    summary[i.risk.level]++;
    if (i.attendance.level === "chronic") summary.chronicAbsentees++;
  }
  return { classId, summary, students: insights, rules: RULES, generatedAt: new Date() };
}

async function getAttendanceAlerts(classId) {
  const query = { isActive: { $ne: false }, class: classId ? classId : { $ne: null } };
  const students = await Student.find(query).lean();
  const { gradesBy, attendanceBy } = await loadData(students.map((s) => s._id));
  const alerts = students
    .map((s) => buildInsight(s, gradesBy, attendanceBy))
    .filter((i) => i.attendance.level !== "none")
    .sort((a, b) => ATT_ORDER[a.attendance.level] - ATT_ORDER[b.attendance.level] || a.attendance.rate - b.attendance.rate)
    .map(({ student, attendance }) => ({ student, attendance }));
  return { alerts, total: alerts.length, rules: RULES, generatedAt: new Date() };
}

module.exports = {
  RULES,
  analyzeAttendance,
  analyzeGrades,
  computeRisk,
  getStudentInsight,
  getClassInsights,
  getAttendanceAlerts,
};
