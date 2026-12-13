// Shared UI for the AI features: risk badge, attendance badge and the
// "why was this student flagged" details.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const RISK_STYLES = {
  high: { label: 'High Risk', color: '#C0392B', bg: '#FDEDEC', icon: 'alert-circle' },
  medium: { label: 'Medium Risk', color: '#B9770E', bg: '#FEF5E7', icon: 'warning' },
  low: { label: 'Low Risk', color: '#1E8449', bg: '#E9F7EF', icon: 'checkmark-circle' },
  unknown: { label: 'No data yet', color: '#7F8C8D', bg: '#F2F4F4', icon: 'help-circle' },
};

const ATTENDANCE_STYLES = {
  chronic: { label: 'Chronic absence', color: '#C0392B', bg: '#FDEDEC' },
  watch: { label: 'Watch attendance', color: '#B9770E', bg: '#FEF5E7' },
};

export const RiskBadge = ({ level = 'unknown', score, compact }) => {
  const s = RISK_STYLES[level] || RISK_STYLES.unknown;
  return (
    <View style={[styles.badge, { backgroundColor: s.bg, borderColor: s.color }]}>
      <Ionicons name={s.icon} size={compact ? 12 : 14} color={s.color} />
      <Text style={[styles.badgeText, { color: s.color }, compact && styles.compactText]}>
        {s.label}
        {score !== null && score !== undefined && level !== 'unknown' ? ` · ${score}` : ''}
      </Text>
    </View>
  );
};

export const AttendanceBadge = ({ level }) => {
  const s = ATTENDANCE_STYLES[level];
  if (!s) return null;
  return (
    <View style={[styles.badge, { backgroundColor: s.bg, borderColor: s.color }]}>
      <Ionicons name="calendar" size={12} color={s.color} />
      <Text style={[styles.badgeText, styles.compactText, { color: s.color }]}>{s.label}</Text>
    </View>
  );
};

const Stat = ({ label, value }) => (
  <View style={styles.stat}>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

// Expanded explanation for one student insight from the /ai endpoints
export const InsightDetails = ({ insight }) => {
  if (!insight) return null;
  const { risk, academic, attendance } = insight;
  const trend = academic?.trend;
  return (
    <View style={styles.details}>
      <View style={styles.statsRow}>
        <Stat label="Exam avg" value={academic?.hasData ? `${academic.averagePercentage}%` : '—'} />
        <Stat label="Attendance" value={attendance?.hasData ? `${attendance.rate}%` : '—'} />
        <Stat
          label="Trend"
          value={trend === null || trend === undefined ? '—' : `${trend > 0 ? '+' : ''}${trend}`}
        />
      </View>

      {risk.reasons.length > 0 ? (
        risk.reasons.map((reason, i) => (
          <View key={i} style={styles.reasonRow}>
            <Ionicons name="ellipse" size={6} color="#7F8C8D" style={styles.bullet} />
            <Text style={styles.reasonText}>{reason}</Text>
          </View>
        ))
      ) : (
        <Text style={styles.reasonText}>
          {risk.level === 'unknown'
            ? 'No grades or attendance recorded yet.'
            : 'No warning signs in grades or attendance.'}
        </Text>
      )}

      <Text style={styles.disclaimer}>
        AI suggestion based on {[risk.basedOn.grades && 'exam scores', risk.basedOn.attendance && 'attendance']
          .filter(Boolean)
          .join(' and ') || 'available data'}
        . It does not change official grades.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 6,
    marginRight: 6,
  },
  badgeText: { fontSize: 12, fontWeight: 'bold', marginLeft: 4 },
  compactText: { fontSize: 11 },
  details: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#ECF0F1',
  },
  statsRow: { flexDirection: 'row', marginBottom: 10 },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 16, fontWeight: 'bold', color: '#2C3E50' },
  statLabel: { fontSize: 11, color: '#7F8C8D', marginTop: 2 },
  reasonRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4 },
  bullet: { marginTop: 6, marginRight: 8 },
  reasonText: { flex: 1, fontSize: 13, color: '#34495E', lineHeight: 18 },
  disclaimer: { marginTop: 8, fontSize: 11, color: '#95A5A6', fontStyle: 'italic' },
});
