/**
 * PublicResultsView Page
 * Displays shared run results for unauthenticated users
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Card } from 'primereact/card';
import { Message } from 'primereact/message';
import {
  PublicRunSettingsPanel,
  PublicHeader,
  LoadingSpinner,
  ResultsHeader,
  ResultContent,
} from '@components/Results';
import { AppFooter } from '@components/AppFooter';
import { publicService, type PublicRunData } from '@services/api';
import type { EquationResults } from '@/types';

const PublicResultsView: React.FC = () => {
  const { token } = useParams<{ token: string }>();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runData, setRunData] = useState<PublicRunData | null>(null);
  const loadPlot = useCallback(
    (name: string) => publicService.downloadPlot(token ?? '', name).then((r) => r.data),
    [token]
  );

  useEffect(() => {
    if (!token) {
      setError('Invalid share link');
      setLoading(false);
      return;
    }

    const fetchPublicRun = async () => {
      try {
        const response = await publicService.getResults(token);
        setRunData(response.data);

        if (response.data.status !== 'completed') {
          setError('This analysis is not yet complete');
        }
      } catch (e: unknown) {
        console.error('Failed to fetch public run:', e);
        const err = e as { response?: { status?: number } };
        if (err.response?.status === 404) {
          setError('This share link is invalid or has been revoked');
        } else {
          setError('Failed to load shared results');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchPublicRun();
  }, [token]);

  return (
    <div className="min-h-screen bg-surface-alt font-sans flex flex-col">
      <PublicHeader />

      <main className="flex-grow py-4 sm:py-10 px-2 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <Card className="shadow-xl border-round-2xl overflow-hidden border-none">
            {/* Loading State */}
            {loading && (
              <LoadingSpinner message="Loading shared results..." className="min-h-[400px] p-6" />
            )}

            {/* Error State */}
            {!loading && error && (
              <div className="flex flex-col items-center justify-center p-6 min-h-[400px]">
                <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-4">
                  <i className="pi pi-exclamation-triangle text-red-500 text-3xl"></i>
                </div>
                <h2 className="text-xl font-bold text-primary font-heading mb-2">
                  Unable to Load Results
                </h2>
                <p className="text-secondary text-center max-w-md mb-6">{error}</p>
                <Message
                  severity="warn"
                  className="max-w-md"
                  content={
                    <span>The share link may have expired or been revoked by the owner.</span>
                  }
                />
              </div>
            )}

            {/* Results */}
            {!loading && !error && runData && (
              <div className="p-0 sm:p-4">
                {/* Header */}
                <ResultsHeader
                  title="Shared Analysis Results"
                  subtitle="These results have been shared publicly by the owner."
                  status="completed"
                />

                {/* Run Settings Panel (Public Mode) */}
                {token && <PublicRunSettingsPanel shareToken={token} />}

                {/* Results Content */}
                {runData.results ? (
                  <ResultContent
                    result={runData.results as EquationResults | string}
                    targetVariable={runData.target_variable}
                    loadPlot={token ? loadPlot : undefined}
                  />
                ) : (
                  <Message severity="warn" text="No results available" className="w-full" />
                )}
              </div>
            )}
          </Card>
        </div>
      </main>

      <AppFooter />
    </div>
  );
};

export default PublicResultsView;
