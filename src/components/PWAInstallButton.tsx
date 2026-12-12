import React, { useEffect, useState } from 'react';
import { Smartphone, Download, X, CheckCircle2, ExternalLink, Copy, Terminal } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallButtonProps {
  onDownloadStandaloneAndroidHtml?: () => void;
  onDownloadApkBuilderScript?: () => void;
}

const DIRECT_ANDROID_WEBAPK_URL =
  'https://ais-pre-m6arj66htj4uidnnbsybgd-820973686485.asia-northeast1.run.app';

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onDownloadStandaloneAndroidHtml,
  onDownloadApkBuilderScript,
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return;
      }
    }
    setShowAndroidGuide(true);
  };

  const handleCopyAndroidUrl = () => {
    const targetUrl =
      window.location.origin.includes('run.app') ? window.location.origin : DIRECT_ANDROID_WEBAPK_URL;
    navigator.clipboard.writeText(targetUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-medium whitespace-nowrap text-white transition-colors hover:bg-emerald-700"
        title="Install AlphaTrace Web App"
      >
        <Smartphone className="h-3.5 w-3.5 text-white" />
        <span>{isInstalled ? 'App Installed' : 'Install Web App'}</span>
      </button>

      {showAndroidGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-zinc-200 bg-white p-6 text-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-zinc-500" />
                <h3 className="text-base font-semibold text-zinc-950">
                  Install Standalone AlphaTrace App
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAndroidGuide(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs text-zinc-600">
              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4">
                <div className="flex items-center gap-1.5 font-medium text-zinc-950">
                  <Download className="h-4 w-4 text-emerald-600" />
                  <span>Standalone Offline Monitor</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-zinc-600">
                  Download the standalone HTML monitor or copy the direct app link below to install AlphaTrace on your home screen.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  {onDownloadStandaloneAndroidHtml && (
                    <button
                      type="button"
                      onClick={() => {
                        onDownloadStandaloneAndroidHtml();
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Monitor (.html)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyAndroidUrl}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-2.5 font-mono text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    <Copy className="h-3.5 w-3.5 text-zinc-500" />
                    <span>{copiedUrl ? 'Copied' : 'Copy App URL'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-md border border-zinc-200 bg-white p-4">
                <div className="flex items-center gap-1.5 font-medium text-zinc-950">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Open in Chrome to Install PWA</span>
                </div>
                <p className="mt-1 text-zinc-600">
                  Open the direct link in Chrome and tap Install App in your browser menu.
                </p>
                <div className="mt-2.5">
                  <a
                    href={DIRECT_ANDROID_WEBAPK_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Direct App URL</span>
                  </a>
                </div>
              </div>

              {onDownloadApkBuilderScript && (
                <div className="rounded-md border border-zinc-200 bg-white p-3.5">
                  <div className="font-medium text-zinc-950">
                    Android TWA Builder Script
                  </div>
                  <button
                    type="button"
                    onClick={() => onDownloadApkBuilderScript()}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
                  >
                    <Terminal className="h-3.5 w-3.5 text-zinc-600" />
                    <span>Download Builder Script (.sh)</span>
                  </button>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAndroidGuide(false)}
                className="rounded-md border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

