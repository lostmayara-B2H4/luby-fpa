'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/lib/auth'
import { useState } from 'react'
import {
  LayoutDashboard,
  Upload,
  FileSpreadsheet,
  DollarSign,
  GitCompare,
  Users,
  Calculator,
  ClipboardList,
  ChevronDown,
  ChevronRight,
  LogOut,
  Heart,
  Calendar,
  ListTree,
  Shield,
  UserCheck,
} from 'lucide-react'

const mainNav = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
]

const importSubmenu = [
  { label: 'Timesheet', href: '/import/timesheet', icon: FileSpreadsheet },
  { label: 'Receitas', href: '/import/receitas', icon: DollarSign },
  { label: 'Despesas', href: '/import/despesas', icon: FileSpreadsheet },
  { label: 'Plano de Saúde', href: '/import/plano-saude', icon: Heart },
]

const bottomNav = [
  { label: 'De-Para', href: '/depara', icon: GitCompare },
  { label: 'Visão DT', href: '/depara-dt', icon: UserCheck },
  { label: 'Colaboradores', href: '/colaboradores', icon: Users },
  { label: 'Custos Brutos', href: '/custos', icon: DollarSign },
  { label: 'Provisionamentos', href: '/provisionamentos', icon: Calendar },
  { label: 'Plano de Contas', href: '/plano-contas', icon: ListTree },
  { label: 'Processar Rateios', href: '/rateios', icon: Calculator },
  { label: 'Permissões', href: '/permissoes', icon: Shield },
  { label: 'Auditoria', href: '/audit', icon: ClipboardList },
]

export default function Sidebar() {
  const pathname = usePathname()
  const [importOpen, setImportOpen] = useState(pathname.startsWith('/import'))

  const isActive = (href: string) => pathname === href
  const isImportActive = pathname.startsWith('/import')

  const linkClasses = (href: string) =>
    `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive(href)
        ? 'bg-blue-500/15 text-blue-400'
        : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
    }`

  return (
    <aside className="w-64 bg-gray-950 border-r border-gray-800 flex flex-col h-screen sticky top-0">
      <div className="px-6 py-5 border-b border-gray-800">
        <h1 className="text-xl font-bold tracking-tight">
          <span className="text-blue-500">Luby</span>{' '}
          <span className="text-gray-200">FP&A</span>
        </h1>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {mainNav.map((item) => (
          <Link key={item.href} href={item.href} className={linkClasses(item.href)}>
            <item.icon className="h-5 w-5 shrink-0" />
            {item.label}
          </Link>
        ))}

        <div>
          <button
            onClick={() => setImportOpen(!importOpen)}
            className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors w-full ${
              isImportActive
                ? 'bg-blue-500/15 text-blue-400'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
            }`}
          >
            <Upload className="h-5 w-5 shrink-0" />
            <span className="flex-1 text-left">Importar</span>
            {importOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>

          {importOpen && (
            <div className="ml-4 mt-1 space-y-1 border-l border-gray-800 pl-3">
              {importSubmenu.map((item) => (
                <Link key={item.href} href={item.href} className={linkClasses(item.href)}>
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>

        {bottomNav.map((item) => (
          <Link key={item.href} href={item.href} className={linkClasses(item.href)}>
            <item.icon className="h-5 w-5 shrink-0" />
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-gray-800">
        <form action={logout}>
          <button
            type="submit"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-red-400 hover:bg-gray-800 transition-colors w-full"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            Sair
          </button>
        </form>
        <p className="text-xs text-gray-600 mt-3 px-3">Luby FP&A v1.0</p>
      </div>
    </aside>
  )
}
