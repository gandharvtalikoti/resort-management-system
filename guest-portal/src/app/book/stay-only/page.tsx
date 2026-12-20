import StayOnlyForm from '@/components/StayOnlyForm';

export const metadata = {
  title: 'Stay Booking Details — Buddha Village Resort',
  description: 'Buddha Village Stay Booking Details Form',
};

export default function StayOnlyBookingPage() {
  return <StayOnlyForm mode="create" />;
}
