import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import {themed} from './theme';

export interface FavoriteLocation {
  name: string;
  latitude: number;
  longitude: number;
}

interface FavoritesListProps {
  visible: boolean;
  favorites: FavoriteLocation[];
  loading: boolean;
  onSelect: (location: FavoriteLocation) => void;
  onClose: () => void;
}

export function FavoritesList({
  visible,
  favorites,
  loading,
  onSelect,
  onClose,
}: FavoritesListProps) {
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
            <Text style={styles.title}>Favorite</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#007AFF" />
              <Text style={styles.loadingText}>Se încarcă favoritele…</Text>
            </View>
          ) : favorites.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Nu ai încă favorite.</Text>
              <Text style={styles.emptySubtext}>
                Alege un loc pe hartă și apasă „Salvează la favorite”.
              </Text>
            </View>
          ) : (
            <FlatList
              data={favorites}
              keyExtractor={(item, index) =>
                `${item.latitude.toFixed(4)}-${item.longitude.toFixed(4)}-${index}`
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.item}
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={styles.itemIcon}>
                    <Text style={styles.itemIconText}>★</Text>
                  </View>
                  <View style={styles.itemContent}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.itemCoords} numberOfLines={1}>
                      {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                    </Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </TouchableOpacity>
              )}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
            />
          )}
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
    maxHeight: '70%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: t.text,
  },
  closeButton: {
    padding: 6,
  },
  closeText: {
    fontSize: 18,
    color: t.muted,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: t.muted,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: t.text,
  },
  emptySubtext: {
    marginTop: 6,
    fontSize: 13,
    color: t.muted,
    textAlign: 'center',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(236,72,153,0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemIconText: {
    fontSize: 16,
    color: '#EC4899',
  },
  itemContent: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '500',
    color: t.text,
  },
  itemCoords: {
    fontSize: 12,
    color: t.muted,
    marginTop: 2,
  },
  chevron: {
    fontSize: 24,
    color: t.muted,
    marginLeft: 8,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: t.line,
    marginLeft: 60,
  },
}),
);
