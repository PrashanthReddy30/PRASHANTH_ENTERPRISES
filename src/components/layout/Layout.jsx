import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { Wifi, WifiOff, Download, X } from 'lucide-react';

export function Layout() {
  const [collapsed, setCollapsed] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showPwaPrompt, setShowPwaPrompt] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const location = useLocation();

  // Scroll to top and close mobile menu on route change
  useEffect(() => {
    window.scrollTo(0, 0);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // PWA Install Prompt listener
  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (isStandalone) return;

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (sessionStorage.getItem('pe_pwa_dismissed') !== '1') {
        setShowPwaPrompt(true);
      }
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowPwaPrompt(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
      setShowPwaPrompt(false);
    }
  };

  const handleDismissPwa = () => {
    sessionStorage.setItem('pe_pwa_dismissed', '1');
    setShowPwaPrompt(false);
  };

  // Online / Offline Intranet monitor
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row antialiased text-slate-800">
      {/* Offline Alert Bar */}
      {!isOnline && (
        <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center gap-2 bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white shadow-md">
          <WifiOff className="h-4 w-4" />
          <span>Local Intranet Disconnected. Offline PWA mode active (Biometric punches buffered locally).</span>
        </div>
      )}

      {/* Desktop Sidebar & Mobile Drawer */}
      <Sidebar 
        collapsed={collapsed} 
        setCollapsed={setCollapsed} 
        mobileOpen={mobileMenuOpen}
        setMobileOpen={setMobileMenuOpen}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Dismissible PWA Install Banner */}
        {showPwaPrompt && deferredPrompt && (
          <div className="bg-blue-700 text-white px-4 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm shadow-sm z-40">
            <div className="flex items-center gap-2 min-w-0">
              <Download className="h-4 w-4 shrink-0" />
              <span className="font-medium truncate">Install Prashanth Enterprises App</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                className="bg-white text-blue-700 hover:bg-blue-50 font-semibold px-3 py-1 rounded-md text-xs transition-colors cursor-pointer"
              >
                Install
              </button>
              <button
                type="button"
                onClick={handleDismissPwa}
                aria-label="Dismiss install banner"
                className="p-1 rounded hover:bg-blue-600 text-white/90 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Top Header */}
        <Header 
          toggleMobileSidebar={() => setMobileMenuOpen(!mobileMenuOpen)}
          pendingCount={4}
        />

        {/* Page Content Container */}
        <main className="flex-1 p-3 sm:p-5 md:p-6 pb-24 md:pb-8 max-w-7xl w-full mx-auto overflow-y-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <BottomNav />
      </div>
    </div>
  );
}

export default Layout;
