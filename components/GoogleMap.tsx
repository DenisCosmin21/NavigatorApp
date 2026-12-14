
import {auth, rememberDestination} from '../services/firebase';
import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  AppState,
  Linking,
  NativeModules,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {Alert, toast} from './ui/Dialog';
import MapView, {Circle, Marker, Polyline, PROVIDER_GOOGLE} from 'react-native-maps';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {FEATURE, themed, useTheme} from './theme';
import {RadialMenu} from './ui/RadialMenu';
import {FeaturesPanel} from './FeaturesPanel';
import {ParkingPanel} from './ParkingPanel';
import {StatsPanel} from './StatsPanel';
import {ZonesPanel} from './ZonesPanel';
import {useZones} from './map/useZones';
import {useFriendTrails} from './map/useFriendTrails';
import {decodePath} from './map/pathMath';
import {useTripStats} from './map/useTripStats';
import {PREF, usePref} from '../services/prefs';
import {DARK_MAP_STYLE} from './map/darkMapStyle';
import {LocatingScreen} from './map/LocatingScreen';
import {useLiveLocation} from './map/useLiveLocation';
import {useMotionSensors} from './map/useMotionSensors';
import {usePlaceSearch} from './map/usePlaceSearch';
import {useFavoriteLocations} from './map/useFavoriteLocations';
import {useLiveSharing} from './map/useLiveSharing';
import {clock, LivePanel} from './social/LivePanel';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {CRASH_KEY, SosPanel, startSos} from './social/SosPanel';
import {CrashAlert} from './social/CrashAlert';
import {useCrashDetection} from './social/crash';
import {parkedAgo, useParking} from './map/useParking';
import {parsePlaceLink, widgetPlaces, type LinkedPlace} from './map/deepLink';
import {registerPush} from '../services/push';
import type {FriendLocation} from '../services/social';
import {LocationDetails} from './LocationDetails';
import {NavigationOverlay} from './NavigationOverlay';
import {useNavigation} from './map/useNavigation';
import type {NavInfo} from './map/navMath';
import {FavoritesList} from './FavoritesList';
import {Alarms, useAlarm, type Alarm} from './Alarms';
import {fetchRoute, type RouteData} from '../services/directionsService';
import type {FavoriteLocation} from '../services/favoritesService';
import {
  DestinationSearch,
  type Destination,
} from './search/DestinationSearch';

const MIN_SPEED_KMH = 2;

type Coordinates = {
  latitude: number;
  longitude: number;
};

type PlacesNativeModule = {
  getApiKey?(): Promise<string>;
};


type GoogleMapProps = {
  destination: Destination | null;
  onDestinationChange: (
    destination: Destination | null,
  ) => void;
  onOpenAccount: () => void;
  onReplayIntro?: () => void;
};

const PlacesModule = NativeModules.PlacesModule as
  | PlacesNativeModule
  | undefined;

/** "@ana · acum 2 min", plus "spre X · ajunge ~18:40" when they're on their way. */
function friendLine(friend: FriendLocation & {groupName?: string}) {
  const ago = Math.max(0, Math.round((Date.now() - friend.updatedAt) / 60000));
  let line = `@${friend.username} · acum ${ago} min`;
  if (friend.groupName) line = `${friend.groupName} · ${line}`;
  if (friend.dest) line += ` · spre ${friend.dest}`;
  if (friend.eta && friend.eta > Date.now()) line += ` · ajunge ~${clock(friend.eta)}`;
  return line;
}


export function GoogleMap({
  destination,
  onDestinationChange,
  onOpenAccount,
  onReplayIntro,
}: GoogleMapProps) {
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const dyn = useMapStyles();
  const [featuresVisible, setFeaturesVisible] = useState(false);
  const [parkingVisible, setParkingVisible] = useState(false);
  const [statsVisible, setStatsVisible] = useState(false);
  const [zonesVisible, setZonesVisible] = useState(false);
  const places = useZones();
  const [zoneAlerts, setZoneAlerts] = usePref(PREF.zoneAlerts);
  const [parkingTimer, setParkingTimer] = usePref(PREF.parkingTimer);
  const [arrivalNotify, setArrivalNotify] = usePref(PREF.arrivalNotify);

  const mapRef = useRef<MapView>(null);
  const lastLocationRef = useRef<Coordinates | null>(null);
  const followLocationRef = useRef(destination === null);
  /** Set below to the navigation's update; called on every GPS fix. */
  const navUpdateRef = useRef<(here: {latitude: number; longitude: number}) => NavInfo | null>(() => null);


  const toastOpacity =
    useRef(new Animated.Value(0)).current;

  const toastY =
    useRef(new Animated.Value(-10)).current;


  const {accelerating, rotating, heading} = useMotionSensors();

  const [mapRotated, setMapRotated] =
    useState(false);

  const {
    suggestions, searchError, searchLoading,
    cancelSearch, onQueryChange, resolveSuggestion,
  } = usePlaceSearch();

  const [searchKey, setSearchKey] =
    useState(0);

  const [focusSearch] = useState(0);

  const {favorites, favoritesLoading, isFavorite, toggleFavorite, setNamedFavorite} =
    useFavoriteLocations();
  const [favoritesListVisible, setFavoritesListVisible] = useState(false);
  const [alarmsVisible, setAlarmsVisible] = useState(false);
  const [liveVisible, setLiveVisible] = useState(false);
  const [sosVisible, setSosVisible] = useState(false);
  const [previewAlarm, setPreviewAlarm] = useState<Alarm | null>(null);
  const activeAlarm = useAlarm();
  const shownAlarm = previewAlarm ?? activeAlarm;
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [route, setRoute] = useState<RouteData | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);



  const {
    initialLocation,
    currentLocation,
    locationAllowed,
    locationError,
    gpsToast,
    setGpsToast,
    speedKmh,
    accuracyMeters,
    retryLocation,
  } = useLiveLocation((next, {firstPrecise}) => {
    lastLocationRef.current = next;
    const navInfo = navUpdateRef.current(next);
    if (followLocationRef.current && mapRef.current) {
      if (navInfo && !navInfo.arrived) {
        // Navigating: the road ahead points up, tilted, close in.
        mapRef.current.animateCamera({center: next, heading: navInfo.bearing, pitch: 45, zoom: 17.5}, {duration: 800});
      } else {
        // The first exact fix also zooms in, so the map opens right on me.
        mapRef.current.animateCamera(firstPrecise ? {center: next, zoom: 16} : {center: next}, {duration: 450});
      }
    }
  });

  // In-app navigation (V4): „Start” keeps you in the app; no voice.
  const routesKey = async () => {
    // A dedicated Routes key (EXPO_PUBLIC_ROUTES_API_KEY in .env.local) wins; otherwise the Maps key.
    const key = process.env.EXPO_PUBLIC_ROUTES_API_KEY || (await PlacesModule?.getApiKey?.());
    if (!key) throw new Error('Cheia Google Maps lipsește.');
    return key as string;
  };
  const destinationRef = useRef(destination);
  destinationRef.current = destination;
  const navigation = useNavigation({
    reroute: async from => {
      const target = destinationRef.current;
      if (!target) throw new Error('Fără destinație.');
      const fresh = await fetchRoute(from, target, await routesKey());
      setRoute(fresh);
      return fresh;
    },
    onArrive: () => {
      const name = destinationRef.current?.name;
      toast(name ? `Ai ajuns la ${name}` : 'Ai ajuns la destinație', {icon: 'flag-checkered', color: FEATURE.stats});
      setRoute(null);
      flatCamera();
    },
  });
  navUpdateRef.current = navigation.update;
  const navigating = navigation.active;

  /** Back from the tilted navigation view to the normal map. */
  const flatCamera = () => {
    const here = lastLocationRef.current;
    mapRef.current?.animateCamera({...(here ? {center: here} : {}), heading: 0, pitch: 0, zoom: 16}, {duration: 500});
  };

  // The destination was cleared (or changed) while navigating: stop.
  useEffect(() => {
    if (navigation.active && destination === null) navigation.stop();
  }, [destination, navigation]);

  const stopNavigation = () => {
    navigation.stop();
    followLocationRef.current = true;
    flatCamera();
  };

  // Back in the app (from another app or the lock screen): straight to where I am now,
  // unless I'm looking at a place or a route.
  const busyRef = useRef(false);
  busyRef.current = destination !== null || route !== null || navigating;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active' || busyRef.current || !lastLocationRef.current) return;
      followLocationRef.current = true;
      mapRef.current?.animateCamera({center: lastLocationRef.current, zoom: 16}, {duration: 400});
    });
    return () => subscription.remove();
  }, []);

  const liveSharing = useLiveSharing(auth.currentUser?.uid, currentLocation, {zones: places.zones, enabled: zoneAlerts});
  // Friends on the move: the route still ahead of them (if they shared one) and where they've been.
  const movingFriends = [
    ...liveSharing.friendLocations.map(f => ({key: 'friend-' + f.uid, color: f.sos ? FEATURE.sos : FEATURE.friends, ...f})),
    ...liveSharing.groupLocations.map(m => ({key: 'group-' + m.groupId + '-' + m.uid, color: FEATURE.alarms, ...m})),
  ];
  const friendTrails = useFriendTrails(movingFriends);

  // V3: crash detection (on by default; switch in the SOS panel).
  const [crashEnabled, setCrashEnabled] = useState(true);
  const [crashAlert, setCrashAlert] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CRASH_KEY).then(value => setCrashEnabled(value !== 'off')).catch(() => {});
  }, []);
  const changeCrashEnabled = (on: boolean) => {
    setCrashEnabled(on);
    AsyncStorage.setItem(CRASH_KEY, on ? 'on' : 'off').catch(() => {});
  };
  useCrashDetection(crashEnabled && !crashAlert, speedKmh, () => setCrashAlert(true));

  const navigateToFriend = (friend: FriendLocation) => {
    selectDestination({
      id: 'friend-' + friend.uid,
      name: `${friend.displayName} (@${friend.username})`,
      latitude: friend.latitude,
      longitude: friend.longitude,
    });
    setDetailsVisible(true);
  };

  const parking = useParking();
  const trips = useTripStats(currentLocation, speedKmh);

  const goToParking = () => {
    if (!parking.spot) return;
    selectDestination({
      id: 'parking',
      name: 'Mașina mea',
      latitude: parking.spot.latitude,
      longitude: parking.spot.longitude,
    });
    setDetailsVisible(true);
  };

  const saveParkingHere = () => {
    const here = lastLocationRef.current;
    if (!here) {
      toast('Încă nu știu unde ești. Așteaptă semnalul GPS.', {icon: 'crosshairs-question', color: FEATURE.alarms});
      return;
    }
    const hadSpot = !!parking.spot;
    parking
      .save(here.latitude, here.longitude)
      .then(() => {
        trips.recordParking();
        toast('Am salvat locul mașinii', {
          icon: 'car',
          color: FEATURE.parking,
          // A new spot can be undone; replacing an old one is done from the panel, on purpose.
          ...(hadSpot ? {} : {action: {label: 'Anulează', onPress: () => parking.clear().catch(() => {})}}),
        });
      })
      .catch(() => toast('Nu am putut salva locul.', {icon: 'alert-circle', color: FEATURE.sos}));
  };

  // No car saved yet: one tap saves it (with „Anulează”); otherwise the parking panel.
  const handleParking = () => {
    if (!parking.spot) {
      saveParkingHere();
      return;
    }
    setParkingVisible(true);
  };

  // „Setează Acasă”: where I am now, or the place selected on the map.
  const setHome = () => {
    const save = (point: {latitude: number; longitude: number} | null) => {
      if (!point) {
        toast('Încă nu știu unde ești. Așteaptă semnalul GPS.', {icon: 'crosshairs-question', color: FEATURE.alarms});
        return;
      }
      setNamedFavorite('Acasă', point.latitude, point.longitude)
        .then(() => toast('Acasă e salvat. O atingere și pornești spre casă.', {icon: 'home', color: FEATURE.home}))
        .catch(() => toast('Nu am putut salva Acasă.', {icon: 'alert-circle', color: FEATURE.sos}));
    };
    Alert.alert('Setează Acasă', destination ? `Folosesc locul ales (${destination.name}) sau unde ești acum?` : 'Salvez ca Acasă locul unde ești acum? Poți alege și o adresă: caut-o sus, apoi apasă din nou „Setează Acasă”.', [
      {text: 'Anulează', style: 'cancel'},
      ...(destination ? [{text: 'Unde sunt acum', onPress: () => save(lastLocationRef.current)}, {text: 'Locul ales', onPress: () => save(destination)}] : [{text: 'Unde sunt acum', onPress: () => save(lastLocationRef.current)}]),
    ]);
  };

  useEffect(() => {
    if (!gpsToast) {
      return;
    }

    toastOpacity.setValue(0);
    toastY.setValue(-10);

    const sequence = Animated.sequence([
      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),

        Animated.timing(toastY, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
      ]),

      Animated.delay(1500),

      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }),
    ]);

    sequence.start(({finished}) => {
      if (finished) {
        setGpsToast(false);
      }
    });

    return () => sequence.stop();
  }, [gpsToast, setGpsToast, toastOpacity, toastY]);



  const selectDestination = (
    next: Destination,
  ) => {
    followLocationRef.current = false;
    // A new place ends the current in-app navigation.
    if (navigation.active) navigation.stop();

    onDestinationChange(next);
    setPreviewAlarm(null);
    setRoute(null);
    setDetailsVisible(false);

    cancelSearch();

    mapRef.current?.animateCamera(
      {
        center: {
          latitude: next.latitude,
          longitude: next.longitude,
        },
        zoom: 15,
      },
      {duration: 550},
    );
  };

  // Push notifications for this account on this device (no-op in builds without push).
  const signedInUid = auth.currentUser?.uid;
  useEffect(() => {
    if (signedInUid) registerPush(signedInUid).catch(() => {});
  }, [signedInUid]);

  // Home-screen widget: keep its places current, and open the place it was tapped on.
  useEffect(() => {
    const widget = NativeModules.Widget as {update(json: string): Promise<boolean>} | undefined;
    widget?.update(JSON.stringify(widgetPlaces(favorites, parking.spot))).catch(() => {});
  }, [favorites, parking.spot]);

  const [linkedPlace, setLinkedPlace] = useState<LinkedPlace | null>(null);
  useEffect(() => {
    Linking.getInitialURL()
      .then(url => setLinkedPlace(parsePlaceLink(url)))
      .catch(() => {});
    const subscription = Linking.addEventListener('url', event => setLinkedPlace(parsePlaceLink(event.url)));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!linkedPlace || initialLocation === null) return;
    const place = linkedPlace;
    // Shortly after: on a cold start the map mounts in the same render as the location.
    const timer = setTimeout(() => {
      setLinkedPlace(null);
      selectDestination({id: 'link-' + place.latitude + ',' + place.longitude, ...place});
      setDetailsVisible(true);
    }, 300);
    return () => clearTimeout(timer);
    // selectDestination is recreated every render; the link is handled once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedPlace, initialLocation]);

  const clearDestination = () => {
    onDestinationChange(null);
    setPreviewAlarm(null);
    setRoute(null);
    setDetailsVisible(false);

    cancelSearch();

    setSearchKey(value => value + 1);

    followLocationRef.current = true;

    if (lastLocationRef.current) {
      mapRef.current?.animateCamera(
        {
          center: lastLocationRef.current,
          zoom: 16,
        },
        {duration: 500},
      );
    }

  };

  const currentFavorite = isFavorite(destination);

  const handleToggleFavorite = async () => {
    if (!destination) return;
    try {
      await toggleFavorite(destination);
    } catch (error) {
      toast('Nu am putut salva locația.', {icon: 'alert-circle', color: FEATURE.sos});
      console.warn('Favorites error:', error);
    }
  };

  const handleSelectFavorite = (favorite: FavoriteLocation) => {
    selectDestination({
      id: `favorite-${favorite.latitude}-${favorite.longitude}`,
      name: favorite.name,
      latitude: favorite.latitude,
      longitude: favorite.longitude,
    });
    setFavoritesListVisible(false);
    setDetailsVisible(true);
  };

  // Step 1: compute the route and preview it on the map.
  const handleGetDirections = async () => {
    if (!destination || !lastLocationRef.current) {
      toast('Încă nu știu unde ești. Așteaptă semnalul GPS.', {icon: 'crosshairs-question', color: FEATURE.alarms});
      return;
    }

    setRouteLoading(true);

    try {
      const apiKey = await routesKey();

      const routeData = await fetchRoute(
        lastLocationRef.current,
        {
          latitude: destination.latitude,
          longitude: destination.longitude,
        },
        apiKey,
      );

      followLocationRef.current = false;
      setRoute(routeData);
      setDetailsVisible(false);

      if (routeData.coordinates.length > 1) {
        mapRef.current?.fitToCoordinates(routeData.coordinates, {
          edgePadding: {top: 180, right: 60, bottom: 320, left: 60},
          animated: true,
        });
      }
    } catch (error) {
      console.warn('Route error:', error);
      toast('Nu am putut calcula traseul. Verifică internetul și încearcă din nou.', {icon: 'wifi-off', color: FEATURE.sos});
    } finally {
      setRouteLoading(false);
    }
  };

  // Step 2: „Start” navigates in the app along the previewed route.
  // The destination is also stored in history.
  const handleStartNavigation = async () => {
    if (!destination || !lastLocationRef.current) {
      return;
    }

    try {
      const uid = auth.currentUser?.uid;
      if (!route || !navigation.start(route, lastLocationRef.current)) {
        toast('Calculează întâi traseul.', {icon: 'map-marker-path', color: FEATURE.alarms});
        return;
      }
      setDetailsVisible(false);
      followLocationRef.current = true;
      const info = navUpdateRef.current(lastLocationRef.current);
      mapRef.current?.animateCamera(
        {center: lastLocationRef.current, heading: info?.bearing ?? 0, pitch: 45, zoom: 17.5},
        {duration: 700},
      );

      trips.recordTrip(
        destination.name,
        route ? route.distanceMeters / 1000 : 0,
        route ? Math.round(route.durationSeconds / 60) : 0,
      );

      if (uid) {
        rememberDestination(uid, destination).catch(() =>
          toast('Destinația nu a putut fi salvată în istoric.', {icon: 'history', color: FEATURE.alarms}),
        );
      }
    } catch (error) {
      console.warn('Navigation error:', error);
      toast('Nu am putut porni navigarea.', {icon: 'alert-circle', color: FEATURE.sos});
    }
  };

  const handleSuggestionSelect = async (place: Destination) => {
    const selected = await resolveSuggestion(place.id);
    if (selected) selectDestination(selected);
  };

  const recenter = () => {
    if (!lastLocationRef.current) {
      return;
    }

    followLocationRef.current = true;

    mapRef.current?.animateCamera(
      {
        center: lastLocationRef.current,
        zoom: 16,
      },
      {duration: 500},
    );
  };

  const toggleCompass = () => {
    const shouldRotate =
      !mapRotated && heading !== null;

    mapRef.current?.animateCamera(
      {
        heading: shouldRotate
          ? heading ?? 0
          : 0,
      },
      {duration: 350},
    );

    setMapRotated(shouldRotate);
  };

  const top =
    Math.max(insets.top, 18) + 12;

  const bottom =
    Math.max(insets.bottom, 12) + 12;

  // The menu ball sits above whatever card is at the bottom (destination, route).
  const ballBottom = bottom + (navigating ? 84 : destination ? (route ? 150 : 86) : 8);

  // Shortcuts under the search bar: home first, then the car, then other favorites.
  const homeFavorite = favorites.find(item => /^acas/i.test(item.name.trim()));
  // Without a home or a parked car, the chip is the action that sets it („Setează Acasă”, „Am parcat”).
  const goTo = (key: string, place: {name: string; latitude: number; longitude: number}) => () =>
    selectDestination({id: 'shortcut-' + key, name: place.name, latitude: place.latitude, longitude: place.longitude});
  type Shortcut = {key: string; label: string; icon: 'home' | 'home-plus' | 'car' | 'parking' | 'star'; color: string; press: () => void; action?: boolean};
  const shortcuts: Shortcut[] = [
    homeFavorite
      ? {key: 'home', label: 'Acasă', icon: 'home', color: FEATURE.home, press: goTo('home', homeFavorite)}
      : {key: 'set-home', label: 'Setează Acasă', icon: 'home-plus', color: FEATURE.home, press: setHome, action: true},
    parking.spot
      ? {key: 'car', label: 'Mașina', icon: 'car', color: FEATURE.parking, press: goTo('car', {name: 'Mașina mea', ...parking.spot})}
      : {key: 'park', label: 'Am parcat', icon: 'parking', color: FEATURE.parking, press: saveParkingHere, action: true},
    ...favorites
      .filter(item => item !== homeFavorite)
      .slice(0, 3)
      .map(item => ({key: 'fav-' + item.latitude + item.longitude, label: item.name, icon: 'star' as const, color: FEATURE.favorites, press: goTo('fav', item)})),
  ];

  if (initialLocation === null) {
    return (
      <LocatingScreen
        error={locationError}
        onRetry={retryLocation}
        onOpenAccount={onOpenAccount}
      />
    );
  }

  const initialCenter = destination
    ? {
        latitude: destination.latitude,
        longitude: destination.longitude,
      }
    : initialLocation;

  return (
    <View style={styles.container}>
      <StatusBar barStyle={t.dark ? 'light-content' : 'dark-content'} />

      <MapView
        // Google Maps does not fully drop a custom style at runtime: remount on light/dark change.
        key={t.dark ? 'map-dark' : 'map-light'}
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={styles.map}

        customMapStyle={t.dark ? DARK_MAP_STYLE : undefined}
        initialRegion={{
          ...(lastLocationRef.current ?? initialCenter),
          latitudeDelta: 0.017,
          longitudeDelta: 0.017,
        }}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        onPanDrag={() => {
          followLocationRef.current = false;
        }}
        onPress={event => {
          // Android also reports marker taps here; those are handled by the marker itself.
          if ((event.nativeEvent as {action?: string}).action === 'marker-press') {
            return;
          }
          const {
            latitude,
            longitude,
          } = event.nativeEvent.coordinate;

          selectDestination({
            id: `point-${latitude}-${longitude}`,
            name: 'Punct selectat pe hartă',
            latitude,
            longitude,
          });

          setSearchKey(value => value + 1);
        }}>

        {places.zones.map(zone => (
          // My places for zone alerts: faint, so they never compete with the route.
          <Circle
            key={'zone-' + zone.id}
            center={zone}
            radius={zone.radius}
            strokeWidth={1.5}
            strokeColor={FEATURE.home + (zoneAlerts ? '99' : '44')}
            fillColor={FEATURE.home + (zoneAlerts ? '1A' : '0D')}
            zIndex={0}
          />
        ))}

        {currentLocation && locationAllowed && accuracyMeters !== null && accuracyMeters >= 20 && (
          // Only worth drawing when the fix is rough: a faint circle in real meters (not screen pixels).
          <Circle
            center={currentLocation}
            radius={Math.min(accuracyMeters, 500)}
            strokeWidth={1}
            strokeColor={FEATURE.me + '55'}
            fillColor={FEATURE.me + '1F'}
            zIndex={1}
          />
        )}

        {currentLocation && locationAllowed && (
          <Marker
            coordinate={currentLocation}
            anchor={{x: 0.5, y: 0.5}}
            flat
            rotation={heading ?? 0}
            // Android draws custom marker views once; keep tracking so the dot is rendered.
            tracksViewChanges
            zIndex={5}
            title="Locația mea">

            <View style={styles.userMarker} collapsable={false}>
              <View style={[styles.userArrow, heading === null && styles.userArrowHidden]} />
              <View style={styles.userDot} />
            </View>

          </Marker>
        )}

        {shownAlarm && (
          <Circle
            center={{
              latitude: shownAlarm.latitude,
              longitude: shownAlarm.longitude,
            }}
            radius={shownAlarm.km * 1000}
            strokeColor="#FFB020"
            strokeWidth={2}
            fillColor="rgba(255,176,32,0.15)"
          />
        )}

        {navigating && navigation.info && navigation.info.ahead.length > 1 ? (
          <Polyline coordinates={navigation.info.ahead} strokeColor="#3B82F6" strokeWidth={8} zIndex={3} />
        ) : route && route.coordinates.length > 1 ? (
          <Polyline
            coordinates={route.coordinates}
            strokeColor="#3B82F6"
            strokeWidth={5}
          />
        ) : null}

        {destination !== null && (
          <Marker
            coordinate={{
              latitude: destination.latitude,
              longitude: destination.longitude,
            }}
            title={destination.name}
            pinColor="#3B82F6"
            onPress={() => setDetailsVisible(true)}
          />
        )}

        {parking.spot && (
          <Marker
            coordinate={{latitude: parking.spot.latitude, longitude: parking.spot.longitude}}
            title="Mașina mea"
            description={`Parcată ${parkedAgo(parking.spot.savedAt)}`}
            anchor={{x: 0.5, y: 0.5}}
            // Android draws custom marker views once; keep tracking so the "P" is rendered.
            tracksViewChanges
            zIndex={4}
            onPress={goToParking}>
            <View style={styles.parkingPin}>
              <Text style={styles.parkingPinText}>P</Text>
            </View>
          </Marker>
        )}

        {movingFriends.map(friend => {
          const ahead = decodePath(friend.path);
          const trail = friendTrails[friend.key] ?? [];
          return (
            <React.Fragment key={'way-' + friend.key}>
              {trail.length > 1 && (
                <Polyline
                  coordinates={trail}
                  strokeColor={friend.color + '80'}
                  strokeWidth={4}
                  lineDashPattern={[2, 8]}
                  zIndex={1}
                />
              )}
              {ahead.length > 1 && (
                <Polyline coordinates={ahead} strokeColor={friend.color} strokeWidth={5} zIndex={2} />
              )}
            </React.Fragment>
          );
        })}

        {liveSharing.friendLocations.map(friend => (
          <Marker
            key={'friend-' + friend.uid}
            coordinate={{latitude: friend.latitude, longitude: friend.longitude}}
            title={friend.sos ? `SOS · ${friend.displayName}` : friend.displayName}
            description={friendLine(friend)}
            pinColor={friend.sos ? 'red' : 'violet'}
            onPress={() => navigateToFriend(friend)}
          />
        ))}
        {liveSharing.groupLocations.map(member => (
          <Marker
            key={'group-' + member.groupId + '-' + member.uid}
            coordinate={{latitude: member.latitude, longitude: member.longitude}}
            title={member.displayName}
            description={friendLine(member)}
            pinColor="orange"
            onPress={() => navigateToFriend(member)}
          />
        ))}
      </MapView>


      <View
        style={[
          styles.topRow,
          {top},
          navigating && styles.hidden,
        ]}>

        <View style={styles.searchArea}>
          <DestinationSearch
            key={searchKey}
            suggestions={suggestions}
            loading={searchLoading}
            error={searchError}
            focusRequest={focusSearch}
            onQueryChange={onQueryChange}
            onSelectDestination={
              handleSuggestionSelect
            }
          />
        </View>

        <TouchableOpacity
          style={styles.accountButton}
          onPress={onOpenAccount}
          accessibilityLabel={liveSharing.requestCount > 0 ? `Contul meu, ${liveSharing.requestCount} cereri de prietenie` : 'Contul meu'}>

          <View style={styles.avatarHead} />
          <View style={styles.avatarBody} />
          {liveSharing.requestCount > 0 && (
            <View style={[styles.favoriteCountBadge, styles.requestBadge]}>
              <Text style={styles.favoriteCountText}>{liveSharing.requestCount}</Text>
            </View>
          )}

        </TouchableOpacity>
      </View>

      {shortcuts.length > 0 && !navigating && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.shortcuts, {top: top + 64}]}
          contentContainerStyle={styles.shortcutsRow}>
          {shortcuts.map(item => (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.8}
              onPress={item.press}
              style={[
                styles.shortcut,
                item.action
                  ? {backgroundColor: t.chrome, borderWidth: 1.5, borderColor: item.color}
                  : {backgroundColor: item.color},
              ]}
              accessibilityLabel={item.action ? item.label : 'Mergi la ' + item.label}>
              <MaterialCommunityIcons name={item.icon} size={15} color={item.action ? item.color : '#FFFFFF'} />
              <Text style={[styles.shortcutText, item.action && {color: t.text}]} numberOfLines={1}>
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {gpsToast && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.gpsToast,
            {
              top: top + 70,
              opacity: toastOpacity,
              transform: [
                {translateY: toastY},
              ],
            },
          ]}>

          <View style={styles.checkCircle}>
            <Text style={styles.checkText}>
              ✓
            </Text>
          </View>

          <Text style={styles.toastText}>
            Locație detectată
          </Text>

        </Animated.View>
      )}

      {speedKmh >= MIN_SPEED_KMH && (
        <View
          style={[
            styles.speedCircle,
            dyn.chrome,
            {
              bottom: ballBottom + 78,
            },
          ]}>

          <Text style={[styles.speedNumber, dyn.text]}>
            {speedKmh}
          </Text>

          <Text style={styles.speedUnit}>
            km/h
          </Text>

          <View
            style={[
              styles.speedDot,
              accelerating &&
                styles.speedDotActive,
            ]}
          />
        </View>
      )}

      <View
        style={[
          styles.rightControls,
          {
            bottom: ballBottom + 78,
          },
        ]}>

        <TouchableOpacity
          style={[
            styles.roundButton,
            dyn.chrome,
            rotating && styles.roundActive,
          ]}
          onPress={toggleCompass}
          accessibilityLabel="Orientează harta">

          <Text style={styles.northLetter}>
            N
          </Text>

          <Text
            style={[
              styles.compassNeedle,
              dyn.text,
              {
                transform: [
                  {
                    rotate:
                      `${heading ?? 0}deg`,
                  },
                ],
              },
            ]}>
            ▲
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.roundButton, dyn.chrome]}
          onPress={recenter}
          accessibilityLabel="Locația curentă">

          <MaterialCommunityIcons name="crosshairs-gps" size={24} color={FEATURE.me} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.sosFloating, {bottom: ballBottom + 9}, liveSharing.sos && styles.sosFloatingActive]}
        onPress={() => setSosVisible(true)}
        accessibilityLabel={liveSharing.sos ? 'SOS activ' : 'SOS'}>
        <MaterialCommunityIcons name="alarm-light" size={18} color="#FFFFFF" />
        <Text style={styles.sosFloatingText}>SOS</Text>
      </TouchableOpacity>

      {route && !navigating && (
        <View style={[styles.routeBadge, dyn.chrome, {bottom: bottom + 95}]}>
          <Text style={[styles.routeBadgeText, dyn.text]}>
            {(route.distanceMeters / 1000).toFixed(1)} km · {Math.round(route.durationSeconds / 60)} min
          </Text>
          <TouchableOpacity
            onPress={handleStartNavigation}
            style={styles.routeStartButton}
            accessibilityLabel="Pornește navigarea">
            <MaterialCommunityIcons name="navigation" size={15} color="#FFFFFF" />
            <Text style={styles.routeBadgeText}>Start</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setRoute(null)}>
            <Text style={[styles.routeBadgeText, dyn.text]}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {destination !== null && !navigating && (
        <View
          style={[
            styles.destinationCard,
            dyn.card,
            {bottom},
          ]}>

          <View style={styles.destinationIcon}>
            <Text style={styles.destinationPin}>
              ⌖
            </Text>
          </View>

          <View style={styles.destinationDetails}>
            <Text style={[styles.destinationTitle, dyn.text]}>
              Destinație selectată
            </Text>

            <Text
              style={[styles.destinationSubtitle, dyn.soft]}
              numberOfLines={1}>
              {destination.name}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.clearDestination, dyn.field]}
            onPress={clearDestination}
            accessibilityLabel="Șterge destinația">

            <Text
              style={[styles.clearDestinationText, dyn.text]}>
              ×
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.destinationAction}
            onPress={() => setDetailsVisible(true)}
            accessibilityLabel="Detalii, favorite și traseu">

            <Text style={styles.destinationArrow}>
              ➜
            </Text>
          </TouchableOpacity>

        </View>
      )}

      {locationError !== '' && (
        <View
          style={[
            styles.errorBanner,
            {
              top: top + 75,
            },
          ]}>

          <Text style={styles.errorBannerText}>
            {locationError}
          </Text>

        </View>
      )}

      {destination !== null && !navigating && (
        <LocationDetails
          name={destination.name}
          latitude={destination.latitude}
          longitude={destination.longitude}
          visible={detailsVisible}
          isFavorite={!!currentFavorite}
          loadingRoute={routeLoading}
          onToggleFavorite={handleToggleFavorite}
          onGetDirections={handleGetDirections}
          onClose={() => setDetailsVisible(false)}
        />
      )}

      {navigating && (
        <NavigationOverlay
          info={navigation.info}
          destinationName={destination?.name ?? ''}
          rerouting={navigation.rerouting}
          top={top}
          bottom={Math.max(insets.bottom, 12)}
          onStop={stopNavigation}
          onRecenter={() => {
            followLocationRef.current = true;
            const here = lastLocationRef.current;
            if (here) {
              mapRef.current?.animateCamera(
                {center: here, heading: navigation.info?.bearing ?? 0, pitch: 45, zoom: 17.5},
                {duration: 500},
              );
            }
          }}
        />
      )}

      <RadialMenu
        hidden={navigating}
        bottom={ballBottom}
        badge={liveSharing.requestCount > 0 || liveSharing.sharing}
        items={[
          {
            key: 'friends',
            label: 'Prieteni',
            icon: 'account-group',
            color: FEATURE.friends,
            badge: liveSharing.friendLocations.length + liveSharing.groupLocations.length || liveSharing.sharing,
            onPress: () => setLiveVisible(true),
          },
          {key: 'parking', label: 'Parcare', icon: 'parking', color: FEATURE.parking, badge: !!parking.spot, onPress: handleParking},
          {
            key: 'favorites',
            label: 'Favorite',
            icon: 'star',
            color: FEATURE.favorites,
            badge: favorites.length || false,
            onPress: () => setFavoritesListVisible(true),
          },
          {key: 'alarms', label: 'Alarme', icon: 'alarm', color: FEATURE.alarms, badge: activeAlarm !== null, onPress: () => setAlarmsVisible(true)},
          {key: 'stats', label: 'Statistici', icon: 'chart-line', color: FEATURE.stats, onPress: () => setStatsVisible(true)},
          {key: 'features', label: 'Funcții', icon: 'tune-variant', color: FEATURE.features, onPress: () => setFeaturesVisible(true)},
        ]}
      />

      {zonesVisible && (
        <ZonesPanel
          zones={places.zones}
          enabled={zoneAlerts}
          here={currentLocation}
          destination={destination}
          sharing={liveSharing.sharing}
          close={() => setZonesVisible(false)}
          add={places.add}
          remove={id => {
            places.remove(id).catch(() => Alert.alert('Locurile mele', 'Locul nu a putut fi șters.'));
          }}
          setEnabled={setZoneAlerts}
        />
      )}

      {statsVisible && (
        <StatsPanel stats={trips.stats} parkings={trips.parkings} close={() => setStatsVisible(false)} reset={trips.reset} />
      )}

      {parkingVisible && parking.spot && (
        <ParkingPanel
          spot={parking.spot}
          timer={parkingTimer}
          close={() => setParkingVisible(false)}
          goToCar={() => {
            setParkingVisible(false);
            goToParking();
          }}
          parkHere={saveParkingHere}
          forget={() => {
            setParkingVisible(false);
            parking.clear().catch(() => {});
          }}
          setPaidUntil={at => parking.setPaidUntil(at).catch(() => Alert.alert('Parcare', 'Nu am putut salva ora.'))}
        />
      )}

      {featuresVisible && (
        <FeaturesPanel
          uid={auth.currentUser?.uid}
          close={() => setFeaturesVisible(false)}
          crash={{enabled: crashEnabled, setEnabled: changeCrashEnabled}}
          parkingTimer={{enabled: parkingTimer, setEnabled: setParkingTimer}}
          arrivalNotify={{enabled: arrivalNotify, setEnabled: setArrivalNotify}}
          zoneAlerts={{enabled: zoneAlerts, setEnabled: setZoneAlerts}}
          placesCount={places.zones.length}
          openPlaces={() => {
            setFeaturesVisible(false);
            setZonesVisible(true);
          }}
          openSos={() => {
            setFeaturesVisible(false);
            setSosVisible(true);
          }}
          openAlarms={() => {
            setFeaturesVisible(false);
            setAlarmsVisible(true);
          }}
          openAccount={() => {
            setFeaturesVisible(false);
            onOpenAccount();
          }}
          replayIntro={() => {
            setFeaturesVisible(false);
            onReplayIntro?.();
          }}
        />
      )}

      {liveVisible && (
        <LivePanel
          uid={auth.currentUser?.uid}
          live={liveSharing}
          destination={destination}
          route={route}
          close={() => setLiveVisible(false)}
        />
      )}

      {sosVisible && (
        <SosPanel
          live={liveSharing}
          location={currentLocation}
          close={() => setSosVisible(false)}
          crash={{
            enabled: crashEnabled,
            setEnabled: changeCrashEnabled,
            test: () => {
              setSosVisible(false);
              setCrashAlert(true);
            },
          }}
        />
      )}

      {crashAlert && (
        <CrashAlert
          onOk={() => setCrashAlert(false)}
          onSos={() => {
            setCrashAlert(false);
            startSos(liveSharing, currentLocation);
          }}
        />
      )}

      {alarmsVisible && (
        <Alarms
          destination={destination}
          route={route}
          close={() => setAlarmsVisible(false)}
          preview={alarm => {
            setPreviewAlarm(alarm);
            setAlarmsVisible(false);
            followLocationRef.current = false;
            mapRef.current?.animateCamera(
              {
                center: {latitude: alarm.latitude, longitude: alarm.longitude},
                zoom: alarm.km > 20 ? 8 : alarm.km > 5 ? 10 : 12,
              },
              {duration: 500},
            );
          }}
        />
      )}

      <FavoritesList
        visible={favoritesListVisible}
        favorites={favorites}
        loading={favoritesLoading}
        onSelect={handleSelectFavorite}
        onClose={() => setFavoritesListVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#07142E',
  },

  map: {
    flex: 1,
  },


  topRow: {
    position: 'absolute',
    left: 15,
    right: 15,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    zIndex: 30,
  },

  searchArea: {
    flex: 1,
  },

  accountButton: {
    width: 55,
    height: 55,
    borderRadius: 28,
    backgroundColor: '#16437F',
    borderWidth: 1,
    borderColor: '#3E78C9',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },

  avatarHead: {
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    marginBottom: 3,
  },

  avatarBody: {
    width: 25,
    height: 13,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    backgroundColor: '#FFFFFF',
  },

  hidden: {display: 'none'},

  gpsToast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 25,
    paddingLeft: 9,
    paddingRight: 17,
    paddingVertical: 9,
    backgroundColor: '#082821',
    borderColor: '#27BC66',
    borderWidth: 1,
    elevation: 7,
    zIndex: 15,
  },

  checkCircle: {
    width: 27,
    height: 27,
    borderRadius: 14,
    marginRight: 9,
    backgroundColor: '#20C85A',
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },

  toastText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },

  userMarker: {
    width: 34,
    height: 34,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userArrow: {
    position: 'absolute',
    top: 0,
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderBottomWidth: 11,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: FEATURE.me,
  },
  userArrowHidden: {opacity: 0},
  userDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: FEATURE.me,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    elevation: 4,
  },

  speedCircle: {
    position: 'absolute',
    left: 15,
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#142C4E',
    borderColor: '#4D84D2',
    borderWidth: 2,
    elevation: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  speedNumber: {
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
  },

  speedUnit: {
    fontSize: 10,
    color: '#B8CDEE',
    marginTop: -3,
  },

  speedDot: {
    position: 'absolute',
    top: 8,
    right: 10,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4079C1',
  },

  speedDotActive: {
    backgroundColor: '#2DDD73',
  },

  rightControls: {
    position: 'absolute',
    right: 15,
    alignItems: 'center',
    gap: 12,
  },

  roundButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#142C4E',
    borderColor: '#4779BC',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },

  roundActive: {
    borderColor: '#52BFFF',
    borderWidth: 2,
  },

  northLetter: {
    fontSize: 11,
    color: '#FC6974',
    fontWeight: '900',
    lineHeight: 13,
  },

  compassNeedle: {
    fontSize: 19,
    lineHeight: 22,
    color: '#FFFFFF',
  },

  recenterIcon: {
    fontSize: 31,
    lineHeight: 36,
    color: '#FFFFFF',
  },

  destinationCard: {
    position: 'absolute',
    left: 14,
    right: 14,
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 15,
    paddingRight: 13,
    borderRadius: 24,
    backgroundColor: '#102645',
    borderColor: '#345A91',
    borderWidth: 1,
    elevation: 8,
  },

  destinationIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#1B4B90',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  destinationPin: {
    fontSize: 28,
    color: '#FFFFFF',
    lineHeight: 35,
  },

  destinationDetails: {
    flex: 1,
  },

  destinationTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },

  destinationSubtitle: {
    color: '#B3C7E6',
    fontSize: 12,
    marginTop: 4,
  },

  clearDestination: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2D4669',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 5,
  },

  clearDestinationText: {
    fontSize: 21,
    lineHeight: 25,
    color: '#FFFFFF',
  },

  destinationAction: {
    width: 41,
    height: 41,
    borderRadius: 21,
    backgroundColor: '#1265F3',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  destinationArrow: {
    fontSize: 26,
    lineHeight: 31,
    color: '#FFFFFF',
  },

  errorBanner: {
    position: 'absolute',
    left: 20,
    right: 20,
    backgroundColor: '#502736',
    borderColor: '#E87C8E',
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    zIndex: 25,
  },

  errorBannerText: {
    color: '#FFE4E8',
    fontSize: 12,

  },


  favoritesFloating: {
    position: 'absolute',
    right: 15,
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#4779BC',
    backgroundColor: '#142C4E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  favoritesFloatingText: {fontSize: 27, color: '#FFD36D'},
  alarmActiveDot: {
    position: 'absolute',
    right: 2,
    top: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#34D399',
  },
  favoriteCountBadge: {
    position: 'absolute',
    right: -5,
    top: -5,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#236DE6',
  },
  favoriteCountText: {color: '#FFFFFF', fontSize: 11, fontWeight: '700'},
  routeBadge: {
    position: 'absolute',
    alignSelf: 'center',
    borderRadius: 16,
    backgroundColor: '#142C4E',
    borderWidth: 1,
    borderColor: '#4779BC',
    paddingHorizontal: 15,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  routeStartButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#1E6FEA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  routeBadgeText: {color: '#FFFFFF', fontSize: 13, fontWeight: '700'},
  requestBadge: {backgroundColor: '#E5484D', top: -4, right: -4},
  parkingPin: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#2563EB',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  parkingPinText: {color: '#FFFFFF', fontSize: 17, fontWeight: '800'},
  parkingButtonText: {color: '#FFFFFF', fontSize: 24, fontWeight: '800'},
  sosFloating: {
    position: 'absolute',
    left: 16,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
    backgroundColor: FEATURE.sos,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    elevation: 8,
  },
  shortcuts: {position: 'absolute', left: 0, right: 0, zIndex: 20},
  shortcutsRow: {paddingHorizontal: 15, gap: 8},
  shortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    maxWidth: 170,
    elevation: 5,
  },
  shortcutText: {color: '#FFFFFF', fontSize: 13, fontWeight: '800'},
  sosFloatingActive: {borderColor: '#FFFFFF', borderWidth: 4},
  sosFloatingText: {color: '#FFFFFF', fontSize: 16, fontWeight: '900'},
});

/** Surfaces over the map that follow light/dark mode. */
const useMapStyles = themed(t =>
  StyleSheet.create({
    chrome: {backgroundColor: t.chrome, borderColor: t.line},
    card: {backgroundColor: t.card, borderColor: t.line},
    text: {color: t.text},
    soft: {color: t.soft},
    field: {backgroundColor: t.field},
  }),
);
