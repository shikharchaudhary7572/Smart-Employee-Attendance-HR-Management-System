import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, CalendarCheck, CalendarDays, Briefcase, User,
  Users, FileBarChart2, Building2, Clock, ShieldCheck,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { apiRequest } from './api/client.js';
import LoginPage from './components/LoginPage.jsx';
import Layout from './components/Layout.jsx';
import { Toast } from './components/UI.jsx';
import { EmployeeOverview, MyAttendanceView, MyLeavesView, ProfileView } from './views/EmployeeViews.jsx';
import { HrAttendanceView, HrEmployeesView, HrLeavesView, HrOverview, HrReportsView } from './views/HrViews.jsx';
import {
  AdminAnalyticsView, AdminDepartmentsView, AdminHolidaysView,
  AdminTimingsView, AdminUsersView,
} from './views/AdminViews.jsx';

function DashboardRouter() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState('');
  const [toast, setToast] = useState(null);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);

  const showToast = useCallback((type, message) => {
    setToast({ type, message, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(id);
  }, [toast]);

  // Default landing tab per role
  useEffect(() => {
    if (!user) {
      setActiveTab('');
      return;
    }
    if (user.role === 'employee') setActiveTab('emp-overview');
    else if (user.role === 'hr') setActiveTab('hr-overview');
    else if (user.role === 'admin') setActiveTab('admin-analytics');
  }, [user]);

  useEffect(() => {
    if (user && (user.role === 'hr' || user.role === 'admin')) {
      apiRequest('/leaves?status=pending')
        .then((res) => setPendingLeaveCount(res.counts?.pending ?? 0))
        .catch(() => {});
    }
  }, [user]);

  const navItems = useMemo(() => {
    if (!user) return [];
    if (user.role === 'employee') {
      return [
        { id: 'emp-overview', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'my-attendance', label: 'Monthly Attendance', icon: CalendarDays },
        { id: 'my-leaves', label: 'Apply & Track Leave', icon: Briefcase },
        { id: 'profile', label: 'My Profile', icon: User, section: 'personal' },
      ];
    }
    if (user.role === 'hr') {
      return [
        { id: 'hr-overview', label: 'HR Overview', icon: LayoutDashboard },
        { id: 'hr-attendance', label: 'All Attendance', icon: CalendarCheck },
        { id: 'hr-leaves', label: 'Leave Approvals', icon: Briefcase, badge: pendingLeaveCount },
        { id: 'hr-employees', label: 'Employee Records', icon: Users },
        { id: 'hr-reports', label: 'Monthly & Late Reports', icon: FileBarChart2 },
        { id: 'emp-overview', label: 'My Check-In', icon: Clock, section: 'personal' },
        { id: 'my-attendance', label: 'My Calendar', icon: CalendarDays, section: 'personal' },
        { id: 'profile', label: 'My Profile', icon: User, section: 'personal' },
      ];
    }
    return [
      { id: 'admin-analytics', label: 'Overall Analytics', icon: LayoutDashboard },
      { id: 'admin-users', label: 'Employees & HR', icon: ShieldCheck },
      { id: 'admin-departments', label: 'Departments', icon: Building2 },
      { id: 'admin-timings', label: 'Office Timings', icon: Clock },
      { id: 'admin-holidays', label: 'Configure Holidays', icon: CalendarDays },
      { id: 'hr-attendance', label: 'All Attendance', icon: CalendarCheck, section: 'personal' },
      { id: 'hr-leaves', label: 'Leave Requests', icon: Briefcase, badge: pendingLeaveCount, section: 'personal' },
      { id: 'profile', label: 'My Profile', icon: User, section: 'personal' },
    ];
  }, [user, pendingLeaveCount]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
          <p className="text-xs font-medium text-slate-500">Loading NexaHR workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const currentNav = navItems.find((i) => i.id === activeTab) || navItems[0];
  const pageTitle = currentNav?.label || 'Dashboard';

  const renderContent = () => {
    switch (activeTab) {
      case 'emp-overview':
        return <EmployeeOverview onToast={showToast} onNavigate={setActiveTab} />;
      case 'my-attendance':
        return <MyAttendanceView onToast={showToast} />;
      case 'my-leaves':
        return <MyLeavesView onToast={showToast} />;
      case 'profile':
        return <ProfileView onToast={showToast} />;
      case 'hr-overview':
        return (
          <HrOverview
            onToast={showToast}
            onNavigate={setActiveTab}
            onPendingCountChange={setPendingLeaveCount}
          />
        );
      case 'hr-attendance':
        return <HrAttendanceView onToast={showToast} />;
      case 'hr-leaves':
        return <HrLeavesView onToast={showToast} onPendingCountChange={setPendingLeaveCount} />;
      case 'hr-employees':
        return <HrEmployeesView onToast={showToast} />;
      case 'hr-reports':
        return <HrReportsView onToast={showToast} />;
      case 'admin-analytics':
        return <AdminAnalyticsView onToast={showToast} onNavigate={setActiveTab} />;
      case 'admin-users':
        return <AdminUsersView onToast={showToast} />;
      case 'admin-departments':
        return <AdminDepartmentsView onToast={showToast} />;
      case 'admin-timings':
        return <AdminTimingsView onToast={showToast} />;
      case 'admin-holidays':
        return <AdminHolidaysView onToast={showToast} />;
      default:
        return <EmployeeOverview onToast={showToast} onNavigate={setActiveTab} />;
    }
  };

  return (
    <>
      <Layout
        navItems={navItems}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        pageTitle={pageTitle}
      >
        {renderContent()}
      </Layout>
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DashboardRouter />
    </AuthProvider>
  );
}
