'use client';

import AuthGate from './components/AuthGate';
import StaffBookingManager from './components/StaffBookingManager';

export default function Home() {
  return (
    <AuthGate>
      <StaffBookingManager />
    </AuthGate>
  );
}
