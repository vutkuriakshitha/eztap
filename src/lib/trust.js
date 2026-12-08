// The checks that make up a helper's trust level. Each one is set only by Firebase or an admin
// (the security rules stop users from giving themselves any of them).
export function trustChecks(profile = {}, vouchCount = 0) {
  return [
    { key: 'email', label: 'Email verified', help: 'Confirmed email or Google account', done: !!profile.verified },
    { key: 'phone', label: 'Phone verified', help: 'SMS code confirmed', done: !!profile.phoneVerified },
    { key: 'id', label: 'ID checked', help: 'ID and selfie reviewed by the EZTAP team', done: !!profile.idChecked },
    { key: 'trusted', label: 'Trusted', help: 'Phone and work proof approved by the EZTAP team', done: !!profile.trusted },
    { key: 'community', label: 'Community trusted', help: '2 or more vouches from customers who hired them', done: vouchCount >= 2 },
  ];
}
