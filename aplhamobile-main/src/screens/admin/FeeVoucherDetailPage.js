import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Image,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { adminAPI, aiAPI } from '../../services/api';

const CONFIDENCE_COLORS = { high: '#1E8449', medium: '#B9770E', low: '#C0392B' };

// What the AI (OCR) read from the voucher image. The admin still checks it.
const OcrPanel = ({ voucher, onRescan, rescanning }) => {
  const ocr = voucher.ocr;
  const formatDate = (d) => (d ? new Date(d).toLocaleDateString() : 'Not found');
  const formatAmount = (o) =>
    o.amount !== null && o.amount !== undefined
      ? `${o.currency ? o.currency + ' ' : ''}${Number(o.amount).toLocaleString()}`
      : 'Not found';

  let body;
  if (!ocr || ocr.status === 'pending') {
    body = <Text style={styles.ocrMuted}>AI is still reading this voucher. Go back and open this page again in a moment.</Text>;
  } else if (ocr.status !== 'completed') {
    body = <Text style={styles.ocrError}>AI could not read this voucher{ocr.error ? `: ${ocr.error}` : ''}</Text>;
  } else {
    body = (
      <>
        {ocr.isFeeVoucher === false && (
          <Text style={styles.ocrError}>This image does not look like a payment receipt.</Text>
        )}
        <Text style={styles.ocrRow}><Text style={styles.ocrLabel}>Transaction ID: </Text>{ocr.transactionId || 'Not found'}</Text>
        <Text style={styles.ocrRow}><Text style={styles.ocrLabel}>Date: </Text>{formatDate(ocr.transactionDate)}</Text>
        <Text style={styles.ocrRow}><Text style={styles.ocrLabel}>Amount: </Text>{formatAmount(ocr)}</Text>
        {ocr.bankName ? <Text style={styles.ocrRow}><Text style={styles.ocrLabel}>Bank: </Text>{ocr.bankName}</Text> : null}
        {ocr.payerName ? <Text style={styles.ocrRow}><Text style={styles.ocrLabel}>Name on receipt: </Text>{ocr.payerName}</Text> : null}
        <Text style={[styles.ocrConfidence, { color: CONFIDENCE_COLORS[ocr.confidence] || '#7F8C8D' }]}>
          Confidence: {ocr.confidence || 'unknown'}
        </Text>
        {ocr.notes ? <Text style={styles.ocrMuted}>{ocr.notes}</Text> : null}
      </>
    );
  }

  return (
    <View style={styles.ocrPanel}>
      <View style={styles.ocrHeader}>
        <Ionicons name="scan" size={16} color="#4A90E2" />
        <Text style={styles.ocrTitle}>AI reading</Text>
        <TouchableOpacity style={styles.rescanButton} onPress={() => onRescan(voucher._id)} disabled={rescanning}>
          {rescanning ? (
            <ActivityIndicator size="small" color="#4A90E2" />
          ) : (
            <Text style={styles.rescanText}>Scan again</Text>
          )}
        </TouchableOpacity>
      </View>
      {body}
      <Text style={styles.ocrDisclaimer}>Check these details against the image before approving.</Text>
    </View>
  );
};

const FeeVoucherDetailPage = ({ route, navigation }) => {
  const { specialStudentId } = route.params;
  const [loading, setLoading] = useState(true);
  const [studentInfo, setStudentInfo] = useState(null);
  const [feeVouchers, setFeeVouchers] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [rescanningId, setRescanningId] = useState(null);

  useEffect(() => {
    fetchFeeVouchersDetail();
  }, [specialStudentId]);

  const fetchFeeVouchersDetail = async () => {
    setLoading(true);
    try {
      const response = await adminAPI.getStudentFeeVouchersAdmin(specialStudentId);
      setStudentInfo(response.data.studentInfo);
      setFeeVouchers(response.data.feeVouchers);
    } catch (error) {
      console.error('Error fetching fee voucher details:', error);
      Alert.alert('Error', 'Failed to load fee voucher details.');
    } finally {
      setLoading(false);
    }
  };

  const rescanVoucher = async (voucherId) => {
    setRescanningId(voucherId);
    try {
      const response = await aiAPI.rescanVoucher(voucherId);
      setFeeVouchers((prev) => prev.map((v) => (v._id === voucherId ? { ...v, ocr: response.data.ocr } : v)));
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not scan the voucher.');
    } finally {
      setRescanningId(null);
    }
  };

  const openImageModal = (imageUrl) => {
    setSelectedImage(imageUrl);
    setModalVisible(true);
  };

  const closeImageModal = () => {
    setModalVisible(false);
    setSelectedImage(null);
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color="#4A90E2" />
        <Text style={styles.loadingText}>Loading fee voucher details...</Text>
      </View>
    );
  }

  if (!studentInfo) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.noDataText}>No student information found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#2C3E50" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Fee Vouchers</Text>
        <View style={{ width: 24 }} />{/* Spacer */}
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.studentInfoCard}>
          {studentInfo.profilePicture ? (
            <Image source={{ uri: studentInfo.profilePicture }} style={styles.profilePicture} />
          ) : (
            <View style={styles.profilePicturePlaceholder}>
              <Ionicons name="person" size={40} color="#4A90E2" />
            </View>
          )}
          <View style={styles.studentDetails}>
            <Text style={styles.studentName}>{studentInfo.fullname}</Text>
            <Text style={styles.studentId}>Student ID: {studentInfo.studentId}</Text>
            <Text style={styles.specialId}>Special ID: {studentInfo.specialStudentId}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Uploaded Vouchers</Text>
        {feeVouchers.length === 0 ? (
          <Text style={styles.noVouchersText}>No fee vouchers uploaded by this student.</Text>
        ) : (
          <View style={styles.voucherGrid}>
            {feeVouchers.map((voucher) => (
              <View key={voucher._id} style={styles.voucherItem}>
                <TouchableOpacity style={styles.voucherImageWrap} onPress={() => openImageModal(voucher.imageUrl)}>
                  <Image source={{ uri: voucher.imageUrl }} style={styles.voucherImage} />
                  <Text style={styles.voucherId}>Voucher ID: {voucher.newId}</Text>
                  <Text style={styles.voucherDate}>Uploaded: {new Date(voucher.uploadedAt).toLocaleDateString()}</Text>
                </TouchableOpacity>
                <OcrPanel voucher={voucher} onRescan={rescanVoucher} rescanning={rescanningId === voucher._id} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={closeImageModal}
      >
        <View style={styles.modalContainer}>
          <TouchableOpacity style={styles.closeButton} onPress={closeImageModal}>
            <Ionicons name="close-circle" size={30} color="white" />
          </TouchableOpacity>
          <Image source={{ uri: selectedImage }} style={styles.enlargedImage} resizeMode="contain" />
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#7F8C8D',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  studentInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  profilePicture: {
    width: 70,
    height: 70,
    borderRadius: 35,
    marginRight: 15,
  },
  profilePicturePlaceholder: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#E1E8ED',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  studentDetails: {
    flex: 1,
  },
  studentName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 5,
  },
  studentId: {
    fontSize: 16,
    color: '#7F8C8D',
  },
  specialId: {
    fontSize: 14,
    color: '#7F8C8D',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 15,
    marginTop: 10,
  },
  noVouchersText: {
    textAlign: 'center',
    color: '#7F8C8D',
    fontSize: 16,
    marginTop: 10,
  },
  voucherGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  voucherItem: {
    width: '100%', // full width so the AI reading fits beside each voucher
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  voucherImageWrap: {
    alignItems: 'center',
  },
  voucherImage: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    marginBottom: 10,
    resizeMode: 'cover',
  },
  voucherId: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 2,
  },
  voucherDate: {
    fontSize: 12,
    color: '#7F8C8D',
  },
  ocrPanel: {
    marginTop: 10,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#F4F8FD',
    borderWidth: 1,
    borderColor: '#D6E6F7',
  },
  ocrHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  ocrTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  rescanButton: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#4A90E2',
    minWidth: 80,
    alignItems: 'center',
  },
  rescanText: {
    fontSize: 12,
    color: '#4A90E2',
    fontWeight: '600',
  },
  ocrRow: {
    fontSize: 13,
    color: '#2C3E50',
    marginBottom: 3,
  },
  ocrLabel: {
    fontWeight: 'bold',
    color: '#566573',
  },
  ocrConfidence: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: 'bold',
  },
  ocrMuted: {
    fontSize: 12,
    color: '#7F8C8D',
    marginTop: 4,
  },
  ocrError: {
    fontSize: 13,
    color: '#C0392B',
    marginBottom: 4,
  },
  ocrDisclaimer: {
    marginTop: 8,
    fontSize: 11,
    color: '#95A5A6',
    fontStyle: 'italic',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  enlargedImage: {
    width: '90%',
    height: '80%',
  },
  closeButton: {
    position: 'absolute',
    top: 40,
    right: 20,
    zIndex: 1,
  },
});

export default FeeVoucherDetailPage;
