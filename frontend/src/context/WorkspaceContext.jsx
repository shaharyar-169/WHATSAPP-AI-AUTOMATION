import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { workspaceApi } from '../services/workspaceApi';

const STORAGE_KEY = 'wa_portal_active_business_id';

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const [availableWorkspaces, setAvailableWorkspaces] = useState([]);
  const [activeBusinessId, setActiveBusinessId] = useState(null);
  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [workspaceSummary, setWorkspaceSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const switchRequestSeq = useRef(0);

  const verifyAndActivate = useCallback(async (businessId, workspaceList) => {
    const seq = ++switchRequestSeq.current;
    const target = workspaceList.find((w) => w.id === businessId);

    if (!target) {
      setError('Selected business workspace is not in the registered list.');
      setLoading(false);
      return false;
    }

    setLoading(true);
    setError('');
    setWorkspaceSummary(null);

    try {
      await workspaceApi.testWorkspaceConnection(businessId);
      if (seq !== switchRequestSeq.current) return false;

      setActiveBusinessId(target.id);
      setActiveWorkspace(target);
      localStorage.setItem(STORAGE_KEY, target.id);

      const summaryRes = await workspaceApi.fetchWorkspaceSummary(businessId);
      if (seq !== switchRequestSeq.current) return false;

      setWorkspaceSummary(summaryRes);
      return true;
    } catch (err) {
      if (seq !== switchRequestSeq.current) return false;
      setError(err?.message || 'Unable to connect to the selected business workspace.');
      return false;
    } finally {
      if (seq === switchRequestSeq.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const initWorkspaces = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await workspaceApi.fetchWorkspaces();
        if (!mounted) return;

        const list = Array.isArray(res.workspaces) ? res.workspaces : [];
        setAvailableWorkspaces(list);

        if (list.length === 0) {
          setLoading(false);
          return;
        }

        const savedId = localStorage.getItem(STORAGE_KEY);
        const initialTarget = list.find((w) => w.id === savedId) || list[0];
        await verifyAndActivate(initialTarget.id, list);
      } catch (err) {
        if (!mounted) return;
        setError(err?.message || 'Failed to load business workspaces.');
        setLoading(false);
      }
    };

    initWorkspaces();
    return () => {
      mounted = false;
    };
  }, [verifyAndActivate]);

  const switchWorkspace = useCallback(
    async (businessId) => {
      if (!businessId || businessId === activeBusinessId) return true;
      return verifyAndActivate(businessId, availableWorkspaces);
    },
    [activeBusinessId, availableWorkspaces, verifyAndActivate]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        availableWorkspaces,
        activeWorkspace,
        activeBusinessId,
        workspaceSummary,
        loading,
        error,
        switchWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
