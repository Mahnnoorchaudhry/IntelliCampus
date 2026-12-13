// Admin: AI Insights - academic risk prediction per class and attendance
// pattern alerts across the school.
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { adminAPI, aiAPI } from '../../services/api';
import { RiskBadge, AttendanceBadge, InsightDetails, RISK_STYLES } from '../../components/AIInsight';

const TABS = [
  { key: 'risk', label: 'Academic Risk' },
  { key: 'attendance', label: 'Attendance Alerts' },
];

const AIInsightsScreen = ({ navigation }) => {
  const [tab, setTab] = useState('risk');
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState(null);
  const [riskData, setRiskData] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const response = await adminAPI.getClasses();
        const list = (response.data.classes || []).sort((a, b) =>
          `${a.classNumber}${a.section}`.localeCompare(`${b.classNumber}${b.section}`, undefined, { numeric: true })
        );
        setClasses(list);
        if (list.length) setClassId(list[0]._id);
        else setLoading(false);
      } catch (e) {
        setError('Could not load classes.');
        setLoading(false);
      }
    })();
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'risk') {
        if (!classId) return;
        const response = await aiAPI.getClassInsights(classId);
        setRiskData(response.data);
      } else {
        const response = await aiAPI.getAttendanceAlerts(classId);
        setAlerts(response.data.alerts);
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load AI insights.');
    } finally {
      setLoading(false);
    }
  }, [tab, classId]);

  useEffect(() => {
    if (classId || tab === 'attendance') load();
  }, [load]);

  const renderClassChips = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={styles.chipsContent}>
      {tab === 'attendance' && (
        <TouchableOpacity
          style={[styles.chip, classId === null && styles.chipActive]}
          onPress={() => setClassId(null)}
        >
          <Text style={[styles.chipText, classId === null && styles.chipTextActive]}>All classes</Text>
        </TouchableOpacity>
      )}
      {classes.map((c) => (
        <TouchableOpacity
          key={c._id}
          style={[styles.chip, classId === c._id && styles.chipActive]}
          onPress={() => setClassId(c._id)}
        >
          <Text style={[styles.chipText, classId === c._id && styles.chipTextActive]}>
            {c.classNumber}-{c.section}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderSummary = () => {
    if (!riskData) return null;
    const { summary } = riskData;
    return (
      <View style={styles.summaryRow}>
        {['high', 'medium', 'low', 'unknown'].map((level) => (
          <View key={level} style={[styles.summaryBox, { backgroundColor: RISK_STYLES[level].bg }]}>
            <Text style={[styles.summaryCount, { color: RISK_STYLES[level].color }]}>{summary[level]}</Text>
            <Text style={[styles.summaryLabel, { color: RISK_STYLES[level].color }]}>
              {level === 'unknown' ? 'No data' : level[0].toUpperCase() + level.slice(1)}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const renderRiskItem = ({ item }) => {
    const expanded = expandedId === item.student._id;
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.8}
        onPress={() => setExpandedId(expanded ? null : item.student._id)}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardInfo}>
            <Text style={styles.name}>{item.student.fullname}</Text>
            <Text style={styles.sub}>
              {item.student.rollNumber ? `Roll ${item.student.rollNumber} · ` : ''}
              {item.student.studentId || 'No ID'}
            </Text>
            <View style={styles.badges}>
              <RiskBadge level={item.risk.level} score={item.risk.score} compact />
              <AttendanceBadge level={item.attendance.level} />
            </View>
          </View>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color="#BDC3C7" />
        </View>
        {expanded && <InsightDetails insight={item} />}
      </TouchableOpacity>
    );
  };

  const renderAlertItem = ({ item }) => (
    <View style={styles.card}>
      <Text style={styles.name}>{item.student.fullname}</Text>
      <Text style={styles.sub}>
        Class {item.student.className || '?'}-{item.student.section || '?'}
        {item.student.rollNumber ? ` · Roll ${item.student.rollNumber}` : ''}
        {` · ${item.attendance.rate}% attendance`}
      </Text>
      <View style={styles.badges}>
        <AttendanceBadge level={item.attendance.level} />
      </View>
      {item.attendance.flags.map((f, i) => (
        <View key={i} style={styles.flagRow}>
          <Ionicons name="ellipse" size={6} color="#7F8C8D" style={styles.bullet} />
          <Text style={styles.flagText}>{f.message}</Text>
        </View>
      ))}
    </View>
  );

  const data = tab === 'risk' ? riskData?.students || [] : alerts || [];
  const emptyText =
    tab === 'risk'
      ? classes.length
        ? 'No students in this class yet.'
        : 'No classes created yet.'
      : 'No attendance problems detected. 🎉';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#2C3E50" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Insights</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => {
              setTab(t.key);
              setExpandedId(null);
              if (t.key === 'risk' && !classId && classes.length) setClassId(classes[0]._id);
            }}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {renderClassChips()}

      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : loading && !data.length ? (
        <ActivityIndicator size="large" color="#4A90E2" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.student._id}
          renderItem={tab === 'risk' ? renderRiskItem : renderAlertItem}
          ListHeaderComponent={tab === 'risk' ? renderSummary : null}
          ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        />
      )}

      <Text style={styles.footer}>
        AI suggestions from exam scores and attendance. Teachers and admins make the final decisions.
      </Text>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7FA' },
  header: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 3,
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#2C3E50' },
  tabs: { flexDirection: 'row', backgroundColor: '#FFFFFF', paddingHorizontal: 12 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: '#4A90E2' },
  tabText: { fontSize: 14, color: '#7F8C8D', fontWeight: '600' },
  tabTextActive: { color: '#4A90E2' },
  chips: { flexGrow: 0, marginTop: 12 },
  chipsContent: { paddingHorizontal: 16 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5DBDB',
    marginRight: 8,
  },
  chipActive: { backgroundColor: '#4A90E2', borderColor: '#4A90E2' },
  chipText: { fontSize: 13, color: '#2C3E50' },
  chipTextActive: { color: '#FFFFFF', fontWeight: 'bold' },
  list: { padding: 16, paddingBottom: 24 },
  summaryRow: { flexDirection: 'row', marginBottom: 12 },
  summaryBox: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, marginHorizontal: 3 },
  summaryCount: { fontSize: 20, fontWeight: 'bold' },
  summaryLabel: { fontSize: 11, fontWeight: '600' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  cardInfo: { flex: 1 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#2C3E50' },
  sub: { fontSize: 12, color: '#7F8C8D', marginTop: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap' },
  flagRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 6 },
  bullet: { marginTop: 6, marginRight: 8 },
  flagText: { flex: 1, fontSize: 13, color: '#34495E' },
  empty: { textAlign: 'center', color: '#7F8C8D', marginTop: 40, fontSize: 15 },
  error: { textAlign: 'center', color: '#C0392B', marginTop: 40, paddingHorizontal: 20 },
  footer: { fontSize: 11, color: '#95A5A6', textAlign: 'center', padding: 10, fontStyle: 'italic' },
});

export default AIInsightsScreen;
