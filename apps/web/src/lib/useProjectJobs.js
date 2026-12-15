import { useEffect, useState } from "react";
import { listFailedJobs, retryFailedJob, sendTestIngestEvent } from "@/lib/api";

export function useProjectJobs(sessionToken, activeProject, onUnauthorized) {
  const [failedJobs, setFailedJobs] = useState([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState(false);
  const [isRetryingId, setIsRetryingId] = useState(null);

  const projectId = activeProject?.id || null;
  const isOwner = activeProject?.role === "owner";

  useEffect(() => {
    if (!sessionToken || !projectId || !isOwner) {
      setFailedJobs([]);
      return;
    }

    let cancelled = false;
    setIsLoadingJobs(true);
    listFailedJobs(sessionToken, projectId)
      .then((jobs) => {
        if (!cancelled) setFailedJobs(jobs);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) onUnauthorized?.();
      })
      .finally(() => {
        if (!cancelled) setIsLoadingJobs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionToken, projectId, isOwner, onUnauthorized]);

  async function handleRetryJob(jobId) {
    if (!sessionToken || !projectId) return;
    setIsRetryingId(jobId);
    try {
      await retryFailedJob(sessionToken, projectId, jobId);
      setFailedJobs((prev) =>
        prev.map((item) => (item.id === jobId ? { ...item, status: "retried" } : item))
      );
    } catch (err) {
      if (err?.status === 401) onUnauthorized?.();
    } finally {
      setIsRetryingId(null);
    }
  }

  async function handleSendTestError(ingestKey) {
    await sendTestIngestEvent(ingestKey);
  }

  return {
    failedJobs,
    isLoadingJobs,
    isRetryingId,
    handleRetryJob,
    handleSendTestError
  };
}
