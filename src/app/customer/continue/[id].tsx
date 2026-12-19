import { Redirect, useLocalSearchParams } from 'expo-router';

// Older links should open the proposal without submitting a response.
export default function ContinueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/customer/proposal/[id]', params: { id } }} />;
}
