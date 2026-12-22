import { StyleSheet, Text, View } from 'react-native';

// Placeholder until phase 2 builds the real "Dziś" screen.
export default function Today() {
  return (
    <View style={styles.root}>
      <Text style={styles.text}>Dziś</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1714' },
  text: { color: '#F2EDE6', fontSize: 32 },
});
