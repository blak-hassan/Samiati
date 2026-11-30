import { AuthGuard } from '../../components/auth/AuthGuard';
import AccountSettingsSync from '../../components/settings/AccountSettingsSync';
import { DashboardAvailability } from '../../components/shared/DashboardAvailability';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    // The local preview can render while Clerk is loading. Connected pages
    // still wait for auth before mounting any account hooks.
    <DashboardAvailability>
      <AuthGuard>
        <AccountSettingsSync />
        {children}
      </AuthGuard>
    </DashboardAvailability>
  );
}
