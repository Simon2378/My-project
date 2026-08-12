// The navigation bar shown on web/PC — a bar pinned to the top, left-aligned
// (brand name, then the nav items), instead of the bottom icons used on
// mobile (see app-tabs.tsx). Expo Router automatically picks this file
// over app-tabs.tsx when running on web, because of the ".web.tsx" suffix.
//
// `<TabSlot>` is where the actual screen content renders, underneath the bar.

import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { AndroidSymbol, SFSymbol, SymbolView } from 'expo-symbols';
import { Pressable, useColorScheme, View, StyleSheet } from 'react-native';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { Colors, Radius, Shadows, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';

export default function AppTabs() {
  const { user } = useAuth();
  const isLecturer = user?.role === 'lecturer';

  return (
    <Tabs style={styles.tabs}>
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="home" href="/" asChild>
            <TabButton sf="house" md="home">
              Home
            </TabButton>
          </TabTrigger>
          <TabTrigger name="timetable" href="/timetable" asChild>
            <TabButton sf="calendar" md="calendar_month">
              Timetable
            </TabButton>
          </TabTrigger>
          <TabTrigger name="scan" href="/scan" asChild>
            <TabButton sf="qrcode.viewfinder" md="qr_code_scanner">
              {isLecturer ? 'Session' : 'Scan'}
            </TabButton>
          </TabTrigger>
          <TabTrigger name="register" href="/register" asChild>
            <TabButton sf="list.clipboard" md="assignment">
              Register
            </TabButton>
          </TabTrigger>
          {isLecturer && (
            <TabTrigger name="students" href="/students" asChild>
              <TabButton sf="person.3" md="people">
                Students
              </TabButton>
            </TabTrigger>
          )}
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton sf="person" md="person">
              Profile
            </TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

type TabButtonProps = TabTriggerSlotProps & {
  sf: SFSymbol; // icon name to use on iOS/macOS (SF Symbols)
  md: AndroidSymbol; // icon name to use on Android/web (Material Symbols)
};

// One clickable item in the top bar: an icon + label, highlighted when it's the active tab.
export function TabButton({ children, isFocused, sf, md, ...props }: TabButtonProps) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' ? 'light' : scheme];

  return (
    <Pressable {...props} style={({ pressed }) => [styles.tabButtonPressable, pressed && styles.pressed]}>
      <ThemedView
        type={isFocused ? 'backgroundSelected' : 'background'}
        style={styles.tabButtonView}>
        <SymbolView
          tintColor={isFocused ? colors.tint : colors.textSecondary}
          name={{ ios: sf, android: md, web: md }}
          size={18}
        />
        <ThemedText type="small" themeColor={isFocused ? 'text' : 'textSecondary'}>
          {children}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

// The bar itself: brand name on the left, then all the TabButtons
// (passed in as `props.children` by the <TabList> above) laid out in a row.
export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.topBar}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        <ThemedText type="smallBold" style={styles.brandText}>
          BernyTrack
        </ThemedText>

        {props.children}
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  topBar: {
    width: '100%',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    alignItems: 'flex-start',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    ...Shadows.card,
  },
  brandText: {
    marginRight: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
  tabButtonPressable: {
    borderRadius: Radius.sm,
  },
  tabButtonView: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.sm,
  },
});
