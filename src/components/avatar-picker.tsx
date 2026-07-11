// The circular profile photo + small camera badge on the Profile screen.
// Tapping the badge shows an action sheet to either take a new photo or
// pick one from the gallery; whichever is picked gets passed up via
// `onChange`, and the Profile screen saves it with updateProfile(...).
// If there's no photo yet, shows `fallbackInitial` (e.g. "J" for "Jane")
// instead of a broken image.

import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AvatarPickerProps = {
  uri?: string;
  fallbackInitial: string;
  size?: number;
  onChange: (uri: string) => void;
};

export function AvatarPicker({ uri, fallbackInitial, size = 96, onChange }: AvatarPickerProps) {
  const theme = useTheme();

  // Opens the OS photo library. Has to ask for permission first — if the
  // user says no, we just show an alert instead of silently failing.
  async function pickFromLibrary() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to choose a picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      onChange(result.assets[0].uri);
    }
  }

  // Same idea as pickFromLibrary but opens the camera directly.
  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow camera access to take a picture.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      onChange(result.assets[0].uri);
    }
  }

  // The little popup menu shown when you tap the camera badge.
  function openPicker() {
    Alert.alert('Update profile picture', undefined, [
      { text: 'Take Photo', onPress: takePhoto },
      { text: 'Choose from Library', onPress: pickFromLibrary },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <View
        style={[
          styles.avatar,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.backgroundElement },
        ]}>
        {uri ? (
          <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        ) : (
          <ThemedText type="title" style={{ fontSize: size / 2.5 }}>
            {fallbackInitial}
          </ThemedText>
        )}
      </View>
      <Pressable
        onPress={openPicker}
        style={[styles.badge, { backgroundColor: theme.tint, borderColor: theme.background }]}>
        <SymbolView name={{ ios: 'camera.fill', android: 'photo_camera', web: 'camera' }} tintColor={theme.onTint} size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    right: -Spacing.one,
    bottom: -Spacing.one,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
