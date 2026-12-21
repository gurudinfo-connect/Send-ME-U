import { useEffect } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Fragment } from 'react';
import { useAuth } from './store';
import { useLang } from './i18n';
import { Toast, BottomNav, PageTransition } from './components/ui';
import ErrorBoundary from './components/ErrorBoundary';
import Splash from './screens/Splash';
import Onboarding from './screens/Onboarding';
import { Login, SignUp, ForgotPassword, ResetPassword, LoginHelp } from './screens/Auth';
import { TermsPage, PrivacyPolicyPage } from './screens/Legal';
import Home from './screens/Home';
import { Chat, Notifications } from './screens/Chat';
import { NewChat, NewGroup } from './screens/NewChat';
import ContactInfo from './screens/ContactInfo';
import Streaks from './screens/Streaks';
import Discover from './screens/Discover';
import Daily from './screens/Daily';
import ChannelClips from './screens/ChannelClips';
import Timeline from './screens/Timeline';
import PersonProfile from './screens/PersonProfile';
import TimelineProfile from './screens/TimelineProfile';
import Calls from './screens/Calls';
import { CreateChannel, StatusPrivacy, AdPreferences } from './screens/DailyCallsMenu';
import PrivateSpace, { LockedChats, SavedLocations } from './screens/PrivateSpace';
import { Stories, StoryCreate } from './screens/Stories';
import { Couple, Journal, SharedGallery, Goals, Invite } from './screens/Couple';
import Calendar from './screens/Calendar';
import LiveLocation from './screens/LiveLocation';
import CoupleSync from './couple/CoupleSync';
import EventSync from './callEvents/EventSync';
import { AutoBackup } from './profile/ChatBackup';
import NotificationHub from './components/NotificationHub';
import CallOverlay from './calls/CallOverlay';
import { EventsList, EventForm, AddGuests, EventDetails, JoinLink } from './screens/CallEvents';
import CallRoom from './screens/CallRoom';
import Memories from './screens/Memories';
import { PrivateGate } from './screens/PrivateLock';
import { Starred, Broadcasts, BroadcastNew, BroadcastView, Communities, CommunityNew, CommunityView, LinkedDevices, Payments } from './screens/MenuPages';
import { Profile, EditProfile, SettingsPage } from './screens/Profile';
import YouPage from './profile/YouPages';

function Protected() {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return null;
  return user ? <><CoupleSync /><EventSync /><AutoBackup /><NotificationHub /><CallOverlay /><Outlet /></> : <Navigate to="/login" replace state={{ from: loc.pathname }} />;
}

// Screens that show the bottom navigation
function WithNav() {
  return (<div className="with-nav"><PageTransition><Outlet /></PageTransition><BottomNav /></div>);
}

function Plain() {
  return <PageTransition><Outlet /></PageTransition>;
}

export default function App() {
  const bootstrap = useAuth((s) => s.bootstrap);
  const logout = useAuth((s) => s.logout);
  const nav = useNavigate();
  const lang = useLang();
  const loc = useLocation();

  useEffect(() => { bootstrap(); }, [bootstrap]);
  useEffect(() => {
    const onExpire = () => { logout(); nav('/login', { replace: true }); };
    window.addEventListener('smu:unauthorized', onExpire);
    return () => window.removeEventListener('smu:unauthorized', onExpire);
  }, [logout, nav]);

  return (
    <div className="shell">
      <div className="device">
        <Fragment key={lang}>{/* new language → screens redraw in it */}
        <ErrorBoundary resetKey={loc.pathname}>
        <Routes>
          <Route element={<Plain />}>
          <Route path="/" element={<Splash />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/login" element={<Login />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/login-help" element={<LoginHelp />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          </Route>

          <Route element={<Protected />}>
            <Route element={<WithNav />}>
              <Route path="/home" element={<Home />} />
              <Route path="/daily" element={<Daily />} />
              <Route path="/timeline" element={<Timeline />} />
              <Route path="/calls" element={<Calls />} />
              <Route path="/calls/schedule" element={<Calls initialTab="schedule" />} />
              <Route path="/profile" element={<TimelineProfile />} />
            </Route>
            <Route element={<Plain />}>
            <Route element={<PrivateGate />}>
              <Route path="/private" element={<PrivateSpace />} />
              <Route path="/private/locked" element={<LockedChats />} />
              <Route path="/private/locations" element={<SavedLocations />} />
              <Route path="/private/couple" element={<Couple />} />
              <Route path="/private/couple/journal" element={<Journal />} />
              <Route path="/private/couple/gallery" element={<SharedGallery />} />
              <Route path="/private/couple/goals" element={<Goals />} />
              <Route path="/private/couple/invite" element={<Invite />} />
              <Route path="/private/couple/location" element={<LiveLocation />} />
            </Route>
            <Route path="/channels/new" element={<CreateChannel />} />
            <Route path="/channels/:id" element={<ChannelClips />} />
            <Route path="/calls/scheduled" element={<Navigate to="/calls/events" replace />} />
            <Route path="/calls/events" element={<EventsList />} />
            <Route path="/calls/events/new" element={<EventForm />} />
            <Route path="/calls/events/guests" element={<AddGuests mode="draft" />} />
            <Route path="/calls/events/:id" element={<EventDetails />} />
            <Route path="/calls/events/:id/edit" element={<EventForm />} />
            <Route path="/calls/events/:id/invite" element={<AddGuests mode="invite" />} />
            <Route path="/calls/join/:meetingId" element={<JoinLink />} />
            <Route path="/calls/room/:id" element={<CallRoom />} />
            <Route path="/settings/status-privacy" element={<StatusPrivacy />} />
            <Route path="/settings/ads" element={<AdPreferences />} />
            <Route path="/you/:page" element={<YouPage />} />
            <Route path="/people/:id" element={<PersonProfile />} />
            <Route path="/timeline/profile" element={<Navigate to="/profile" replace />} />
            <Route path="/profile/settings" element={<Profile />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/memories" element={<Memories />} />
            <Route path="/chats/new" element={<NewChat />} />
            <Route path="/groups/new" element={<NewGroup />} />
            <Route path="/chats/:id" element={<Chat />} />
            <Route path="/streaks" element={<Streaks />} />
            <Route path="/chats/:id/info" element={<ContactInfo />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/starred" element={<Starred />} />
            <Route path="/broadcasts" element={<Broadcasts />} />
            <Route path="/broadcasts/new" element={<BroadcastNew />} />
            <Route path="/broadcasts/:id" element={<BroadcastView />} />
            <Route path="/communities" element={<Communities />} />
            <Route path="/communities/new" element={<CommunityNew />} />
            <Route path="/communities/:id" element={<CommunityView />} />
            <Route path="/devices" element={<LinkedDevices />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/stories" element={<Stories />} />
            <Route path="/stories/new" element={<StoryCreate />} />
            <Route path="/couple/*" element={<Navigate to="/private/couple" replace />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/profile/edit" element={<EditProfile />} />
            <Route path="/settings/:section" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ErrorBoundary>
        </Fragment>
        <Toast />
      </div>
    </div>
  );
}
