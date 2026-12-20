import { NavLink } from 'react-router-dom';
import { History, Home, UserRound } from 'lucide-react';

const tabs = [
  { to: '/', label: 'Beranda', icon: Home, end: true },
  { to: '/activity', label: 'Log', icon: History, end: false },
  { to: '/profile', label: 'Gue', icon: UserRound, end: false },
];

export default function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card">
      <span className="p6-snowcap" aria-hidden="true" />
      <div className="safe-bottom mx-auto flex w-full max-w-md items-stretch px-4 pt-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `relative flex flex-1 flex-col items-center gap-1 py-1.5 text-[0.65rem] font-medium ${
                  isActive ? 'text-ink' : 'text-soft'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="p6-candy absolute -top-1.5 h-0.5 w-8 rounded-full bg-accent" />
                  )}
                  <Icon size={20} strokeWidth={isActive ? 2.3 : 1.9} />
                  {tab.label}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
