import StayCelebrationForm from '@/components/StayCelebrationForm';

export const metadata = {
  title: 'Guest Stay & Celebration Booking — Buddha Village Resort',
  description: 'Buddha Village Guest Stay and Celebration Booking Details Form',
};

export default function StayCelebrationBookingPage() {
  return <StayCelebrationForm mode="create" />;
}
