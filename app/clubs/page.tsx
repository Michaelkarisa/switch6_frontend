import { redirect } from 'next/navigation';

export default function ClubsIndex() {
  redirect('/clubs/manage');
}
