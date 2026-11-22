import { Tabs } from 'expo-router';
import { TabBar } from '../../../src/components/TabBar';

/** The four tabs (design: Leren, Ontdekken, Berichten, Profiel). Each screen draws its own top bar. */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="ontdekken" />
      <Tabs.Screen name="berichten" />
      <Tabs.Screen name="profiel" />
    </Tabs>
  );
}
