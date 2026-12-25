import { Fragment, Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './store';
import { useLang } from './i18n';
import { Toast, BottomNav, PageTransition } from './components/ui';
import ErrorBoundary from './components/ErrorBoundary';
import { listenProfileLinks } from './services/deepLinks';
import Splash from './screens/Splash';
import CoupleSync from './couple/CoupleSync';
import EventSync from './callEvents/EventSync';
import { AutoBackup } from './profile/ChatBackup';
import NotificationHub from './components/NotificationHub';
import CallOverlay from './calls/CallOverlay';

// Every screen is its own download: the app opens with only the shell + the screen you are on, instead of loading all ~60 screens first.
// A failed download (weak signal, or the app was updated while it was open) is retried once, then the page reloads ONCE to pick up the new files.
const reloadOnce = () => {
  try { if (sessionStorage.getItem('smu_chunk_reload')) return false; sessionStorage.setItem('smu_chunk_reload', '1'); } catch { return false; }
  window.location.reload(); return true;
};
const retry = (load) => () => load().catch(() => new Promise((r) => setTimeout(r, 700)).then(load)).catch((e) => { if (reloadOnce()) return new Promise(() => {}); throw e; });
const loaders = [];
const screen = (load, name) => { loaders.push(load); return lazy(retry(name ? () => load().then((m) => ({ default: m[name] })) : load)); };
const publicScreen = (load, name) => { const c = screen(load, name); loaders.pop(); return c; }; // sign-in / legal pages are not worth preloading for a signed-in user
// Once signed in, download every screen quietly in the background (main tabs and Chat first). After that, moving between pages is instant:
// the files are already on the phone, so nothing is fetched when you tap.
let preloaded = false;
function preloadScreens() {
  if (preloaded) return; preloaded = true;
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  const queue = [...loaders]; // already in priority order below; the loader list is filled by the screen() calls
  const next = () => { const f = queue.shift(); if (!f) return; f().catch(() => {}).finally(() => idle(next)); };
  next(); next(); // two at a time
}

const Onboarding = publicScreen(() => import('./screens/Onboarding'));
const Login = publicScreen(() => import('./screens/Auth'), 'Login');
const SignUp = publicScreen(() => import('./screens/Auth'), 'SignUp');
const ForgotPassword = publicScreen(() => import('./screens/Auth'), 'ForgotPassword');
const ResetPassword = publicScreen(() => import('./screens/Auth'), 'ResetPassword');
const LoginHelp = publicScreen(() => import('./screens/Auth'), 'LoginHelp');
const TermsPage = publicScreen(() => import('./screens/Legal'), 'TermsPage');
const PrivacyPolicyPage = publicScreen(() => import('./screens/Legal'), 'PrivacyPolicyPage');
const Home = screen(() => import('./screens/Home'));
const Chat = screen(() => import('./screens/Chat'), 'Chat');
const Notifications = screen(() => import('./screens/Chat'), 'Notifications');
const NewChat = screen(() => import('./screens/NewChat'), 'NewChat');
const NewGroup = screen(() => import('./screens/NewChat'), 'NewGroup');
const ContactInfo = screen(() => import('./screens/ContactInfo'));
const Streaks = screen(() => import('./screens/Streaks'));
const Discover = screen(() => import('./screens/Discover'));
const Daily = screen(() => import('./screens/Daily'));
const ParentalControls = screen(() => import('./profile/ParentalControls'));
const ChannelClips = screen(() => import('./screens/ChannelClips'));
const ChannelUploads = screen(() => import('./screens/ChannelUploads'));
const Timeline = screen(() => import('./screens/Timeline'));
const PersonProfile = screen(() => import('./screens/PersonProfile'));
const TimelineProfile = screen(() => import('./screens/TimelineProfile'));
const Calls = screen(() => import('./screens/Calls'));
const CreateChannel = screen(() => import('./screens/DailyCallsMenu'), 'CreateChannel');
const StatusPrivacy = screen(() => import('./screens/DailyCallsMenu'), 'StatusPrivacy');
const AdPreferences = screen(() => import('./screens/DailyCallsMenu'), 'AdPreferences');
const PrivateSpace = screen(() => import('./screens/PrivateSpace'));
const LockedChats = screen(() => import('./screens/PrivateSpace'), 'LockedChats');
const SavedLocations = screen(() => import('./screens/PrivateSpace'), 'SavedLocations');
const Stories = screen(() => import('./screens/Stories'), 'Stories');
const StoryCreate = screen(() => import('./screens/Stories'), 'StoryCreate');
const Couple = screen(() => import('./screens/Couple'), 'Couple');
const Journal = screen(() => import('./screens/Couple'), 'Journal');
const SharedGallery = screen(() => import('./screens/Couple'), 'SharedGallery');
const Goals = screen(() => import('./screens/Couple'), 'Goals');
const Invite = screen(() => import('./screens/Couple'), 'Invite');
const Calendar = screen(() => import('./screens/Calendar'));
const LiveLocation = screen(() => import('./screens/LiveLocation'));
const EventsList = screen(() => import('./screens/CallEvents'), 'EventsList');
const EventForm = screen(() => import('./screens/CallEvents'), 'EventForm');
const AddGuests = screen(() => import('./screens/CallEvents'), 'AddGuests');
const EventDetails = screen(() => import('./screens/CallEvents'), 'EventDetails');
const JoinLink = screen(() => import('./screens/CallEvents'), 'JoinLink');
const CallRoom = screen(() => import('./screens/CallRoom'));
const Memories = screen(() => import('./screens/Memories'));
const PrivateGate = screen(() => import('./screens/PrivateLock'), 'PrivateGate');
const Starred = screen(() => import('./screens/MenuPages'), 'Starred');
const Broadcasts = screen(() => import('./screens/MenuPages'), 'Broadcasts');
const BroadcastNew = screen(() => import('./screens/MenuPages'), 'BroadcastNew');
const BroadcastView = screen(() => import('./screens/MenuPages'), 'BroadcastView');
const Communities = screen(() => import('./screens/MenuPages'), 'Communities');
const CommunityNew = screen(() => import('./screens/MenuPages'), 'CommunityNew');
const CommunityView = screen(() => import('./screens/MenuPages'), 'CommunityView');
const LinkedDevices = screen(() => import('./screens/MenuPages'), 'LinkedDevices');
const Payments = screen(() => import('./screens/MenuPages'), 'Payments');
const Profile = screen(() => import('./screens/Profile'), 'Profile');
const EditProfile = screen(() => import('./screens/Profile'), 'EditProfile');
const AvatarCreator = screen(() => import('./avatar/AvatarCreator'), 'default');
const PublicProfile = publicScreen(() => import('./screens/PublicProfile'));
const QrScan = screen(() => import('./screens/QrScan'), 'default');
const SettingsPage = screen(() => import('./screens/Profile'), 'SettingsPage');
const YouPage = screen(() => import('./profile/YouPages'));

// While a screen's files download we show an empty screen of the right size (no spinner flash for a few milliseconds)
const Wait = () => <div className="screen" aria-busy="true" />;

function Protected() {
  const { user, ready } = useAuth();
  const loc = useLocation();
  useEffect(() => { if (ready && user) setTimeout(preloadScreens, 600); }, [ready, user]);
  if (!ready) return null;
  return user ? <><CoupleSync /><EventSync /><AutoBackup /><NotificationHub /><CallOverlay /><Outlet /></> : <Navigate to="/login" replace state={{ from: loc.pathname }} />;
}

// Screens that show the bottom navigation
function WithNav() {
  return (<div className="with-nav"><PageTransition><Suspense fallback={<Wait />}><Outlet /></Suspense></PageTransition><BottomNav /></div>);
}

function Plain() {
  return <PageTransition><Suspense fallback={<Wait />}><Outlet /></Suspense></PageTransition>;
}

export default function App() {
  const bootstrap = useAuth((s) => s.bootstrap);
  const logout = useAuth((s) => s.logout);
  const nav = useNavigate();
  const lang = useLang();
  const loc = useLocation();

  useEffect(() => { bootstrap(); }, [bootstrap]);
  useEffect(() => listenProfileLinks((username) => nav(`/@${username}`)), [nav]);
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
          <Route path="/:atName" element={<PublicProfile />} />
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
            <Route path="/channels/:id/uploads" element={<ChannelUploads />} />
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
            <Route path="/you/parental" element={<ParentalControls />} />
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
            <Route path="/profile/avatar" element={<AvatarCreator />} />
            <Route path="/scan" element={<QrScan />} />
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
