import { lazy, Suspense, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './lib/app';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import Home from './pages/Home';
import Detail from './pages/Detail';
import { Login, ResetPassword } from './pages/Auth';
import { Profile, Wishlist } from './pages/Account';
import Cart from './pages/Cart';

const Admin = lazy(() => import('./admin/Admin'));

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, authReady } = useApp();
  const { pathname } = useLocation();
  if (!authReady) return <Loading />;
  return session ? children : <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
}

/** Convenience redirect only. The real protection is Row Level Security in the database. */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { session, profile, authReady } = useApp();
  const { pathname } = useLocation();
  if (!authReady) return <Loading />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  return profile?.role === 'admin' ? children : <Navigate to="/unauthorized" replace />;
}

const Message = ({ title }: { title: string }) => (
  <div className="wrap py-24 text-center"><h1>{title}</h1><Link to="/" className="btn mt-8">Go to the homepage</Link></div>
);

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/admin/*" element={<RequireAdmin><Admin /></RequireAdmin>} />
        <Route element={<Layout />}>
          {/* One scrolling page: each of these addresses jumps to its section */}
          <Route path="/" element={<Home />} />
          <Route path="/gallery" element={<Home />} />
          <Route path="/create" element={<Home />} />
          <Route path="/about" element={<Home />} />
          <Route path="/contact" element={<Home />} />
          <Route path="artwork/:id" element={<Detail />} />
          <Route path="login" element={<Login />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="cart" element={<RequireAuth><Cart /></RequireAuth>} />
          <Route path="wishlist" element={<RequireAuth><Wishlist /></RequireAuth>} />
          <Route path="profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="unauthorized" element={<Message title="You don't have access to that page" />} />
          <Route path="*" element={<Message title="Page not found" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
