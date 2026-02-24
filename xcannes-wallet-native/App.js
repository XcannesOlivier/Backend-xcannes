/**
 * Xcannes Wallet — React Native App Entry Point
 */

import React from 'react';
import AppNavigator from './src/navigation/AppNavigator';

// Silence console in production builds (prevent info leaks in device logs)
if (!__DEV__) {
  console.error = () => {};
  console.log = () => {};
  console.warn = () => {};
}

export default function App() {
  return <AppNavigator />;
}
