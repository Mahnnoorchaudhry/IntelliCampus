import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE_URL } from '../../services/api';
import VerifiedBadge from '../../components/VerifiedBadge';

const TeacherProfileScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    qualification: '',
    experience: '',
    subjects: [],
    profileImage: '',
    isVerified: false,
    currentPay: 0,
    futurePay: 0,
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswordSection, setShowPasswordSection] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchProfile();
    }, [])
  );

  const fetchProfile = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      if (!token) {
        Alert.alert('Error', 'Authentication token not found. Please login again.');
        navigation.replace('Login');
        return;
      }
      const response = await fetch(`${API_BASE_URL}/profile/teacher`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        console.log('Fetched profile data:', data);
        // Include isVerified status from teacher data
        setProfile({
          ...data.profile,
          isVerified: data.profile.isVerified || false
        });
      } else {
        Alert.alert('Error', 'Failed to load profile');
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      Alert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please grant camera roll permissions to continue');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true, // Request base64 directly
      allowsMultipleSelection: false,
    });

    if (!result.canceled && result.assets[0]) {
      const selectedImage = result.assets[0];
      setProfile(prev => ({
        ...prev,
        profileImage: selectedImage.uri, // For local display
        profileImageBase64: selectedImage.base64, // For sending to backend
        profileImageType: selectedImage.mimeType, // For sending to backend
      }));
    }
  };

  const handleSave = async () => {
    if (showPasswordSection && password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    if (showPasswordSection && password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }

    try {
      setSaving(true);
      const token = await AsyncStorage.getItem('userToken');
      
      const updateData = {
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        address: profile.address,
        qualification: profile.qualification,
        experience: profile.experience,
        subjects: profile.subjects,
      };

      // Only include image data if a new image was picked
      if (profile.profileImageBase64 && profile.profileImageType) {
        updateData.profileImageBase64 = profile.profileImageBase64;
        updateData.profileImageType = profile.profileImageType;
      }

      if (showPasswordSection && password) {
        updateData.password = password;
      }

      const response = await fetch(`${API_BASE_URL}/profile/teacher`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateData),
      });

      if (response.ok) {
        const responseData = await response.json();
        Alert.alert('Success', 'Profile updated successfully');
        setPassword('');
        setConfirmPassword('');
        setShowPasswordSection(false);
        // Clear base64 data after successful upload to prevent re-upload on next save
        setProfile(prev => {
          const newProfile = {
            ...prev,
            profileImage: responseData.profile.profileImage, // Update profileImage with the URL from the backend
            profileImageBase64: null,
            profileImageType: null
          };
          console.log('Profile state after update:', newProfile.profileImage);
          return newProfile;
        });

        // Update user data in AsyncStorage
        const storedUserData = await AsyncStorage.getItem('userData');
        let parsedUserData = storedUserData ? JSON.parse(storedUserData) : {};
        parsedUserData.img = responseData.profile.profileImage;
        console.log('Updating AsyncStorage with:', parsedUserData);
        await AsyncStorage.setItem('userData', JSON.stringify(parsedUserData));
        console.log('AsyncStorage updated.');

        fetchProfile(); // Re-fetch profile to ensure latest data, including image, is displayed
      } else {
        const error = await response.json();
        Alert.alert('Error', error.message || 'Failed to update profile');
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      Alert.alert('Error', 'Network error occurred');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007bff" />
        <Text style={styles.loadingText}>Loading Profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.title}>My Profile</Text>
        <View style={styles.backButton} />
      </View>

      {/* Profile Image */}
      <View style={styles.imageSection}>
        {/* Verification Badge */}
        <View style={styles.verificationContainer}>
          <VerifiedBadge isVerified={profile.isVerified} size="large" />
        </View>
        <TouchableOpacity onPress={pickImage} style={styles.imageContainer}>
          {profile.profileImage ? (
            <Image key={profile.profileImage} source={{ uri: profile.profileImage }} style={styles.profileImage} />
          ) : (
            <Image source={require('../../../assets/images/teacher.png')} style={styles.profileImage} />
          )}
        </TouchableOpacity>
      </View>

      {/* Basic Information */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Basic Information</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            value={profile.name}
            onChangeText={(text) => setProfile(prev => ({ ...prev, name: text }))}
            placeholder="Enter your name"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={profile.email}
            onChangeText={(text) => setProfile(prev => ({ ...prev, email: text }))}
            placeholder="Enter your email"
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Phone</Text>
          <TextInput
            style={styles.input}
            value={profile.phone}
            onChangeText={(text) => setProfile(prev => ({ ...prev, phone: text }))}
            placeholder="Enter your phone number"
            keyboardType="phone-pad"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Address</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={profile.address}
            onChangeText={(text) => setProfile(prev => ({ ...prev, address: text }))}
            placeholder="Enter your address"
            multiline
            numberOfLines={3}
          />
        </View>
      </View>

      {/* Professional Information */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Professional Information</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Qualification</Text>
          <TextInput
            style={styles.input}
            value={profile.qualification}
            onChangeText={(text) => setProfile(prev => ({ ...prev, qualification: text }))}
            placeholder="Enter your qualification"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Experience (years)</Text>
          <TextInput
            style={styles.input}
            value={String(profile.experience)}
            onChangeText={(text) => setProfile(prev => ({ ...prev, experience: Number(text) }))}
            placeholder="Enter years of experience"
            keyboardType="numeric"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Subjects</Text>
          <Text style={styles.subjectsText}>
            {profile.subjects && profile.subjects.length > 0 
              ? profile.subjects.join(', ')
              : 'No subjects assigned'
            }
          </Text>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Current Pay</Text>
          <Text style={styles.subjectsText}>
            {profile.currentPay !== undefined ? `${profile.currentPay}` : 'N/A'}
          </Text>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Future Pay</Text>
          <Text style={styles.subjectsText}>
            {profile.futurePay !== undefined ? `${profile.futurePay}` : 'N/A'}
          </Text>
        </View>
      </View>

      {/* Change Password Section */}
      <View style={styles.section}>
        <TouchableOpacity 
          style={styles.passwordToggle}
          onPress={() => setShowPasswordSection(!showPasswordSection)}
        >
          <Text style={styles.passwordToggleText}>
            {showPasswordSection ? 'Hide' : 'Change Password'}
          </Text>
        </TouchableOpacity>

        {showPasswordSection && (
          <>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>New Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter new password"
                secureTextEntry
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Confirm Password</Text>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm new password"
                secureTextEntry
              />
            </View>
          </>
        )}
      </View>

      {/* Save Button */}
      <TouchableOpacity 
        style={[styles.saveButton, saving && styles.saveButtonDisabled]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.saveButtonText}>Save Changes</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  header: {
    backgroundColor: '#007bff',
    padding: 20,
    paddingTop: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
    textAlign: 'center',
  },
  imageSection: {
    alignItems: 'center',
    paddingVertical: 20,
    backgroundColor: '#fff',
    marginBottom: 10,
  },
  imageContainer: {
    position: 'relative',
  },
  verificationContainer: {
    marginBottom: 10,
  },
  profileImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: '#007bff',
  },
  placeholderImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#e9ecef',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#dee2e6',
    borderStyle: 'dashed',
  },
  placeholderText: {
    color: '#6c757d',
    fontSize: 12,
    textAlign: 'center',
  },
  section: {
    backgroundColor: '#fff',
    padding: 20,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  inputGroup: {
    marginBottom: 15,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#dee2e6',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  subjectsText: {
    fontSize: 16,
    color: '#495057',
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#dee2e6',
  },
  passwordToggle: {
    backgroundColor: '#007bff',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 15,
  },
  passwordToggleText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: '#28a745',
    padding: 15,
    borderRadius: 8,
    margin: 20,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: '#6c757d',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default TeacherProfileScreen;
