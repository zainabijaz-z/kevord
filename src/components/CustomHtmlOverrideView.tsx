import React, {useEffect, useState} from 'react';
import type {SiteCustomHtmlConfig} from '../types';
import {fetchCustomHtmlPage} from '../services/siteUpdatesService';

interface CustomHtmlOverrideViewProps {
  config: SiteCustomHtmlConfig;
}

/**
 * Displays the Owner/Manager-uploaded .html page full-screen to non-Owner/non-Manager
 * users and signed-out visitors inside a strictly isolated iframe (no allow-same-origin)
 * with no sign-in or bypass controls exposed on the page.
 */
export const CustomHtmlOverrideView: React.FC<CustomHtmlOverrideViewProps> = ({
  config,
}) => {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setHtmlContent(null);
    void fetchCustomHtmlPage(config.pageId, {authenticated: false})
      .then((payload) => {
        if (active) setHtmlContent(payload.htmlContent);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load page.');
        }
      });
    return () => {
      active = false;
    };
  }, [config.pageId]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-white">
      {htmlContent !== null ? (
        <iframe
          title={config.displayName || config.fileName}
          srcDoc={htmlContent}
          sandbox="allow-scripts allow-forms allow-popups allow-downloads"
          referrerPolicy="no-referrer"
          className="h-full w-full border-0"
        />
      ) : error ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#F6F5FA] p-6 text-center">
          <p className="text-[14px] font-semibold text-[#1F2937]">
            This page is temporarily unavailable.
          </p>
          <p className="max-w-sm text-[12.5px] text-[#6B7280]">{error}</p>
        </div>
      ) : (
        <div className="h-full w-full bg-[#F6F5FA]" aria-hidden="true" />
      )}
    </div>
  );
};
