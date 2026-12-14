import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
} from 'react-native';
import {themed} from './theme';

interface LocationDetailsProps {
  name: string;
  latitude: number;
  longitude: number;
  visible: boolean;
  isFavorite: boolean;
  loadingRoute?: boolean;
  onToggleFavorite: () => void;
  onGetDirections: () => void;
  onClose: () => void;
}

export function LocationDetails({
  name,
  latitude,
  longitude,
  visible,
  isFavorite,
  loadingRoute = false,
  onToggleFavorite,
  onGetDirections,
  onClose,
}: LocationDetailsProps) {
  const styles = useStyles();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerTextContainer}>
              <Text style={styles.title} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.coordinatesText}>
                {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Draw Route In-App */}
          <TouchableOpacity
            style={styles.directionsButton}
            onPress={onGetDirections}
            disabled={loadingRoute}
            activeOpacity={0.8}
          >
            {loadingRoute ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.directionsButtonText}>Vezi traseul</Text>
            )}
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Favorite Toggle */}
          <TouchableOpacity
            style={[
              styles.favoriteButton,
              isFavorite && styles.favoriteButtonActive,
            ]}
            onPress={onToggleFavorite}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.favoriteButtonText,
                isFavorite && styles.favoriteButtonTextActive,
              ]}
            >
              {isFavorite ? '★ Salvat la favorite' : '☆ Salvează la favorite'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.dismissButton} onPress={onClose}>
            <Text style={styles.dismissText}>Închide</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: t.scrim,
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: t.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  headerTextContainer: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: t.text,
  },
  coordinatesText: {
    fontSize: 13,
    color: t.muted,
    marginTop: 2,
  },
  closeButton: {
    padding: 6,
  },
  closeText: {
    fontSize: 18,
    color: t.muted,
  },
  divider: {
    height: 1,
    backgroundColor: t.line,
    marginVertical: 12,
  },
  directionsButton: {
    backgroundColor: '#2F7BFF',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  directionsButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  favoriteButton: {
    backgroundColor: t.card,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: t.line,
  },
  favoriteButtonActive: {
    backgroundColor: 'rgba(236,72,153,0.14)',
    borderColor: '#EC4899',
  },
  favoriteButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: t.soft,
  },
  favoriteButtonTextActive: {
    color: '#EC4899',
  },
  dismissButton: {
    marginTop: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  dismissText: {
    fontSize: 15,
    color: t.muted,
  },
}),
);
