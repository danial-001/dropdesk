'use client';

import * as Dialog from '@radix-ui/react-dialog';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  House,
  Layers,
  LogOut,
  Menu as MenuIcon,
  Search,
  Settings,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { signOut } from '@/app/actions';
import { Wordmark } from './wordmark';

const navigation = [
  { href: '/overview', text: 'Overview', icon: House },
  { href: '/requests', text: 'Requests', icon: Folder },
  { href: '/files', text: 'Files', icon: FileText },
  { href: '/brand-kits', text: 'Brand kits', icon: Layers },
];
type Workspace = { name: string; hasLogo: boolean; userName: string };

function WorkspaceMenu({ workspace }: { workspace: Workspace }) {
  return (
    <Menu.Root>
      <Menu.Trigger className="workspace-switch">
        {workspace.hasLogo && (
          <Image src="/api/logo/workspace" alt="" width={26} height={26} unoptimized />
        )}
        <span>{workspace.name}</span>
        <ChevronDown size={16} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu" align="start" sideOffset={6}>
          <Menu.Item asChild>
            <Link href="/settings">
              <Settings size={17} /> Settings
            </Link>
          </Menu.Item>
          <Menu.Item
            onSelect={() => {
              void signOut();
            }}
          >
            <LogOut size={17} /> Sign out
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Sidebar({
  workspace,
  initials,
  close,
}: {
  workspace: Workspace;
  initials: string;
  close?: () => void;
}) {
  const path = usePathname();
  return (
    <div className="sidebar-inner">
      <Link
        href="/overview"
        className="sidebar-brand"
        onClick={close}
        aria-label="DropDesk overview"
      >
        <Wordmark light />
      </Link>
      <WorkspaceMenu workspace={workspace} />
      <nav aria-label="Workspace" className="main-nav">
        {navigation.map(({ href, text, icon: Icon }) => (
          <Link
            href={href}
            key={href}
            onClick={close}
            aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined}
          >
            <Icon size={20} strokeWidth={1.75} />
            {text}
          </Link>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <Link href="/settings" onClick={close}>
          <span className="avatar">{initials}</span>
          <span>{workspace.userName}</span>
        </Link>
      </div>
    </div>
  );
}

export function AgencyShell({
  workspace,
  unread,
  children,
}: {
  workspace: Workspace;
  unread: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const active = navigation.find(({ href }) => path === href || path.startsWith(href + '/'));
  const current = active?.text ?? (path === '/activity' ? 'Activity' : 'Settings');
  const initials = workspace.userName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name[0]?.toUpperCase())
    .join('');
  return (
    <div className="agency-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <aside className="sidebar">
        <Sidebar workspace={workspace} initials={initials} />
      </aside>
      <div className="agency-content">
        <header className="topbar">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              className="icon-button mobile-menu"
              aria-label="Open workspace navigation"
            >
              <MenuIcon size={22} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="dialog-backdrop" />
              <Dialog.Content className="mobile-sidebar">
                <Dialog.Title className="sr-only">Workspace navigation</Dialog.Title>
                <Dialog.Description className="sr-only">Go to a workspace page.</Dialog.Description>
                <Dialog.Close className="icon-button drawer-close" aria-label="Close navigation">
                  <X size={22} />
                </Dialog.Close>
                <Sidebar workspace={workspace} initials={initials} close={() => setOpen(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/overview" aria-label="Home">
              <House size={19} />
            </Link>
            <ChevronRight aria-hidden="true" size={15} />
            {active && path !== active.href ? (
              <Link href={active.href}>{current}</Link>
            ) : (
              <span aria-current="page">{current}</span>
            )}
          </nav>
          <form action="/files" className="header-search" role="search">
            <label htmlFor="header-search" className="sr-only">
              Search files
            </label>
            <Search size={17} aria-hidden="true" />
            <input id="header-search" name="q" placeholder="Search files…" maxLength={120} />
          </form>
          <Link
            href="/settings"
            className="avatar top-avatar"
            aria-label={initials + ' workspace settings'}
          >
            {initials}
          </Link>
          <Link
            href="/activity"
            className="icon-button notification"
            aria-label={unread ? `Activity, ${unread} unread` : 'Activity'}
          >
            <Bell size={22} />
            {unread > 0 && <span aria-hidden="true" />}
          </Link>
        </header>
        <main id="main-content" className="agency-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
