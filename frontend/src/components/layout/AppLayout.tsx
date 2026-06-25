import { NavLink, Outlet } from 'react-router-dom'
import {
  MessageSquare,
  Phone,
  Bot,
  ClipboardList,
  LayoutDashboard,
  Zap,
  LogOut,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/auth'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/messages', label: 'Messages', icon: MessageSquare },
  { to: '/voice', label: 'Voice', icon: Phone },
  { to: '/ai-workflows', label: 'AI Workflows', icon: Bot },
  { to: '/audit', label: 'Audit Log', icon: ClipboardList },
]

export function AppLayout() {
  const clearToken = useAuthStore((s) => s.clearToken)

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <aside className="w-60 flex-none flex flex-col bg-gray-900 border-r border-gray-800">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-5 py-5 border-b border-gray-800">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">CPaaS</p>
            <p className="text-xs text-gray-500">Platform</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-blue-600/20 text-blue-400'
                    : 'text-gray-500 hover:bg-gray-800 hover:text-gray-200',
                )
              }
            >
              <Icon className="w-4 h-4 flex-none" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="px-3 py-4 border-t border-gray-800">
          <button
            onClick={clearToken}
            className="flex w-full items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-800 hover:text-red-400 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  )
}
