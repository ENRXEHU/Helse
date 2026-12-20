import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { Session } from '@supabase/supabase-js';
import { configured, supabase } from './src/lib/supabase';
import LoginScreen from './src/screens/LoginScreen';
import OverviewScreen from './src/screens/OverviewScreen';
import TodayScreen from './src/screens/TodayScreen';
import TrendsScreen from './src/screens/TrendsScreen';
import ActivitiesScreen from './src/screens/ActivitiesScreen';
import FoodScreen from './src/screens/FoodScreen';
import TrainingScreen from './src/screens/TrainingScreen';
import { c } from './src/theme';

const Tab = createBottomTabNavigator();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: c.bg, card: c.card, border: c.border, primary: c.accent, text: c.text } };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!configured) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '700', marginBottom: 8 }}>Supabase er ikke satt opp</Text>
        <Text style={{ color: c.muted }}>Lag filen app/.env med EXPO_PUBLIC_SUPABASE_URL og EXPO_PUBLIC_SUPABASE_ANON_KEY (se README), og start appen på nytt.</Text>
      </View>
    );
  }
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center' }}><ActivityIndicator color={c.accent} /></View>;

  return (
    <NavigationContainer theme={theme}>
      <StatusBar style="light" />
      {session ? (
        <Tab.Navigator screenOptions={({ route }) => ({ headerShown: false, tabBarShowLabel: false, tabBarIcon: ({ color }) => <Text numberOfLines={1} style={{ color, fontSize: 12, fontWeight: '600' }}>{route.name}</Text>, tabBarIconStyle: { width: '100%', height: 24 }, tabBarItemStyle: { justifyContent: 'center' }, tabBarStyle: Platform.OS === 'web' ? { height: 84, paddingTop: 6, paddingBottom: 30 } : undefined, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.muted })}>
          <Tab.Screen name="Oversikt" component={OverviewScreen} />
          <Tab.Screen name="I dag" component={TodayScreen} />
          <Tab.Screen name="Mat" component={FoodScreen} />
          <Tab.Screen name="Trening" component={TrainingScreen} />
          <Tab.Screen name="Trender" component={TrendsScreen} />
          <Tab.Screen name="Aktiviteter" component={ActivitiesScreen} />
        </Tab.Navigator>
      ) : (
        <LoginScreen />
      )}
    </NavigationContainer>
  );
}
