import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { useTitle } from '../components/ui';
import Bell from '../components/Bell';
import { useApp } from '../lib/app';
import Overview from './Overview';
import Artworks from './Artworks';
import { Inquiries, Requests } from './Customers';
import Orders from './Orders';
import SettingsPage from './SettingsPage';

export default function Admin() {
  useTitle('Studio admin', true);
  const { signOut } = useApp();
  const tab = ({ isActive }: { isActive: boolean }) => `shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${isActive ? 'bg-amethyst' : 'hover:bg-panel'}`;
  return (
    <>
      <header className="border-b border-silver/15 bg-deep">
        <div className="wrap flex flex-wrap items-center justify-between gap-3 py-3">
          <strong className="font-display text-xl">Studio admin</strong>
          <div className="flex gap-2"><Bell /><Link to="/" className="btn-line">View site</Link><button className="btn-line" onClick={signOut}>Log out</button></div>
          <nav className="flex w-full gap-1 overflow-x-auto">
            <NavLink end to="/admin" className={tab}>Overview</NavLink>
            <NavLink to="/admin/artworks" className={tab}>Artworks</NavLink>
            <NavLink to="/admin/orders" className={tab}>Orders</NavLink>
            <NavLink to="/admin/requests" className={tab}>Custom requests</NavLink>
            <NavLink to="/admin/inquiries" className={tab}>Enquiries</NavLink>
            <NavLink to="/admin/settings" className={tab}>Settings</NavLink>
          </nav>
        </div>
      </header>
      <main className="wrap py-8">
        <Routes>
          <Route index element={<Overview />} />
          <Route path="artworks" element={<Artworks />} />
          <Route path="orders" element={<Orders />} />
          <Route path="requests" element={<Requests />} />
          <Route path="inquiries" element={<Inquiries />} />
          <Route path="settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </>
  );
}
