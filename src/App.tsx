import {
  Check,
  ChevronRight,
  ClipboardCheck,
  Combine,
  Copy,
  Download,
  FileCode2,
  FileText,
  Filter,
  FolderOpen,
  Gauge,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  type ChangeEvent,
  type DragEvent,
  type RefObject,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  buildContextPack,
  estimateTokens,
  isIgnoredPath,
  type PackFile,
} from "./contextPacker";
import { SAMPLE_FILES } from "./sample";

export interface WorkspaceFile extends PackFile {
  selected: boolean;
  ignored: boolean;
}

interface HeaderBarProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onCopy: () => void;
  onDownload: () => void;
}

interface FileRailProps {
  files: WorkspaceFile[];
  selectedCount: number;
  budget: number;
  redact: boolean;
  notice: string;
  isDragging: boolean;
  onBudgetChange: (budget: number) => void;
  onRedactChange: (redact: boolean) => void;
  onToggle: (path: string) => void;
  onToggleAll: () => void;
  onReset: () => void;
  onDragEnter: () => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}

interface PackPanelProps {
  content: string;
  tokens: number;
  includedCount: number;
  trimmedCount: number;
  redactionCount: number;
  onCopy: () => void;
}

function formatTokens(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return value.toLocaleString();
}

function parseBudget(value: string): number {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
}

function fileTypeIcon(path: string) {
  if (/\.(?:ts|tsx|js|jsx|py|rs|go|java)$/i.test(path)) {
    return <FileCode2 size={16} aria-hidden="true" />;
  }
  return <FileText size={16} aria-hidden="true" />;
}

async function readWorkspaceFiles(fileList: FileList): Promise<{
  files: WorkspaceFile[];
  skipped: number;
}> {
  const sourceFiles = Array.from(fileList);
  const results = await Promise.all(
    sourceFiles.map(async (file): Promise<WorkspaceFile | undefined> => {
      const path =
        (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      if (isIgnoredPath(path) || file.size > 200_000) return undefined;
      const content = await file.text();
      if (content.includes("\0")) return undefined;
      return { path, content, selected: true, ignored: false };
    }),
  );
  const files = results.filter((file): file is WorkspaceFile => Boolean(file));
  return { files, skipped: sourceFiles.length - files.length };
}

function downloadText(fileName: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${fileName.replace(/\.json$/i, "") || "context"}-pack.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function HeaderBar({ fileInputRef, onFileChange, onCopy, onDownload }: HeaderBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <Combine size={22} aria-hidden="true" />
        </div>
        <div>
          <strong>ContextWelder</strong>
          <span>Bounded context packs</span>
        </div>
      </div>
      <div className="header-actions">
        <div className="local-chip">
          <span className="status-dot" />
          Local only
        </div>
        <button
          className="button button-quiet"
          type="button"
          onClick={() => fileInputRef.current?.click()}
        >
          <FolderOpen size={16} aria-hidden="true" />
          <span>Open files</span>
        </button>
        <button className="button button-quiet" type="button" onClick={onCopy}>
          <Copy size={16} aria-hidden="true" />
          <span>Copy pack</span>
        </button>
        <button className="button button-primary" type="button" onClick={onDownload}>
          <Download size={16} aria-hidden="true" />
          <span>Download</span>
        </button>
        <input
          ref={fileInputRef}
          className="sr-only"
          type="file"
          multiple
          accept="text/*,.md,.ts,.tsx,.js,.jsx,.py,.rs,.go,.java,.json,.yaml,.yml"
          onChange={onFileChange}
        />
      </div>
    </header>
  );
}

function FileList({
  files,
  onToggle,
}: {
  files: WorkspaceFile[];
  onToggle: (path: string) => void;
}) {
  return (
    <div className="file-list">
      {files.map((file) => (
        <label
          key={file.path}
          className={`file-row ${file.ignored ? "ignored" : ""} ` +
            `${file.selected ? "selected" : ""}`}
        >
          <input
            type="checkbox"
            checked={file.selected}
            disabled={file.ignored}
            onChange={() => onToggle(file.path)}
          />
          <span className="file-icon">{fileTypeIcon(file.path)}</span>
          <span className="file-copy">
            <strong title={file.path}>{file.path}</strong>
            <small>
              {file.ignored
                ? "ignored by safety rules"
                : `${estimateTokens(file.content)} tokens`}
            </small>
          </span>
          <ChevronRight size={14} aria-hidden="true" />
        </label>
      ))}
    </div>
  );
}

function FileRail({
  files,
  selectedCount,
  budget,
  redact,
  notice,
  isDragging,
  onBudgetChange,
  onRedactChange,
  onToggle,
  onToggleAll,
  onReset,
  onDragEnter,
  onDragLeave,
  onDrop,
}: FileRailProps) {
  const visibleFiles = files.filter((file) => !file.ignored);
  const totalTokens = files.reduce(
    (sum, file) => sum + estimateTokens(file.content),
    0,
  );
  return (
    <section
      className={`file-rail ${isDragging ? "is-dragging" : ""}`}
      onDragEnter={(event) => {
        event.preventDefault();
        onDragEnter();
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          onDragLeave();
        }
      }}
      onDrop={onDrop}
      aria-label="Context files"
    >
      <div className="rail-bar">
        <div>
          <Filter size={16} aria-hidden="true" />
          <span>Context files</span>
        </div>
        <button
          className="icon-button"
          type="button"
          onClick={onReset}
          title="Reset sample"
        >
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="pack-controls">
        <label>
          <span>Token budget</span>
          <input
            type="number"
            min="0"
            step="100"
            value={budget}
            onChange={(event) => onBudgetChange(parseBudget(event.target.value))}
          />
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={redact}
            onChange={(event) => onRedactChange(event.target.checked)}
          />
          <span>
            <LockKeyhole size={14} aria-hidden="true" />
            Redact
          </span>
        </label>
      </div>
      <div className="file-summary">
        <button type="button" onClick={onToggleAll}>
          <span className={selectedCount === visibleFiles.length ? "checked" : ""}>
            {selectedCount === visibleFiles.length ? <Check size={12} /> : null}
          </span>
          {selectedCount} of {visibleFiles.length} selected
        </button>
        <span className="disk-tokens">{formatTokens(totalTokens)} tokens on disk</span>
      </div>
      <FileList files={files} onToggle={onToggle} />
      <div className="rail-footer">
        {isDragging ? "Drop files to add them" : notice || "Drop text files or use Open files"}
      </div>
    </section>
  );
}

function PackPanel({
  content,
  tokens,
  includedCount,
  trimmedCount,
  redactionCount,
  onCopy,
}: PackPanelProps) {
  return (
    <section className="pack-panel" aria-label="Context pack preview">
      <div className="pack-header">
        <div>
          <span>Generated pack</span>
          <h1>Markdown context</h1>
        </div>
        <button className="mini-button" type="button" onClick={onCopy}>
          <ClipboardCheck size={14} aria-hidden="true" />
          Copy
        </button>
      </div>
      <div className="pack-metrics">
        <div>
          <Gauge size={17} aria-hidden="true" />
          <span>Estimated</span>
          <strong>{formatTokens(tokens)}</strong>
        </div>
        <div>
          <FileText size={17} aria-hidden="true" />
          <span>Files</span>
          <strong>{includedCount}</strong>
        </div>
        <div>
          <ShieldCheck size={17} aria-hidden="true" />
          <span>Redacted</span>
          <strong>{redactionCount}</strong>
        </div>
        <div>
          <Sparkles size={17} aria-hidden="true" />
          <span>Trimmed</span>
          <strong>{trimmedCount}</strong>
        </div>
      </div>
      <pre aria-label="Generated context pack">{content}</pre>
      <div className="pack-footer">
        <ShieldCheck size={14} aria-hidden="true" />
        Source files stay in this browser
      </div>
    </section>
  );
}

function useWorkspace() {
  const [files, setFiles] = useState<WorkspaceFile[]>(SAMPLE_FILES);
  const [budget, setBudget] = useState(1600);
  const [redact, setRedact] = useState(true);
  const [notice, setNotice] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedCount = files.filter((file) => file.selected && !file.ignored).length;
  const pack = useMemo(
    () =>
      buildContextPack(
        files.filter((file) => file.selected && !file.ignored),
        { budget, redact },
      ),
    [files, budget, redact],
  );

  function applyFiles(next: WorkspaceFile[], skipped = 0): void {
    setFiles(next);
    setNotice(
      skipped
        ? `Loaded ${next.filter((file) => !file.ignored).length} files; skipped ${skipped}.`
        : `Loaded ${next.filter((file) => !file.ignored).length} files.`,
    );
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const fileList = event.target.files;
    if (fileList?.length) {
      void readWorkspaceFiles(fileList).then((result) =>
        applyFiles(result.files, result.skipped),
      );
    }
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files.length) {
      void readWorkspaceFiles(event.dataTransfer.files).then((result) =>
        applyFiles(result.files, result.skipped),
      );
    }
  }

  function toggleFile(path: string): void {
    setFiles((current) =>
      current.map((file) =>
        file.path === path ? { ...file, selected: !file.selected } : file,
      ),
    );
  }

  function toggleAll(): void {
    const select = selectedCount < files.filter((file) => !file.ignored).length;
    setFiles((current) =>
      current.map((file) => (file.ignored ? file : { ...file, selected: select })),
    );
  }

  function reset(): void {
    setFiles(SAMPLE_FILES);
    setBudget(1600);
    setRedact(true);
    setNotice("");
  }

  function copyPack(): void {
    void navigator.clipboard
      .writeText(pack.content)
      .then(() => setNotice("Context pack copied."))
      .catch(() => setNotice("Clipboard access was blocked."));
  }

  function downloadPack(): void {
    downloadText("context", pack.content);
    setNotice("Context pack downloaded.");
  }

  return {
    files,
    budget,
    redact,
    notice,
    isDragging,
    fileInputRef,
    selectedCount,
    pack,
    setBudget,
    setRedact,
    setIsDragging,
    handleFileChange,
    handleDrop,
    toggleFile,
    toggleAll,
    reset,
    copyPack,
    downloadPack,
  };
}

export default function App() {
  const workspace = useWorkspace();
  return (
    <div className="app-shell">
      <HeaderBar
        fileInputRef={workspace.fileInputRef}
        onFileChange={workspace.handleFileChange}
        onCopy={workspace.copyPack}
        onDownload={workspace.downloadPack}
      />
      <main className="workspace">
        <FileRail
          files={workspace.files}
          selectedCount={workspace.selectedCount}
          budget={workspace.budget}
          redact={workspace.redact}
          notice={workspace.notice}
          isDragging={workspace.isDragging}
          onBudgetChange={workspace.setBudget}
          onRedactChange={workspace.setRedact}
          onToggle={workspace.toggleFile}
          onToggleAll={workspace.toggleAll}
          onReset={workspace.reset}
          onDragEnter={() => workspace.setIsDragging(true)}
          onDragLeave={() => workspace.setIsDragging(false)}
          onDrop={workspace.handleDrop}
        />
        <PackPanel
          content={workspace.pack.content}
          tokens={workspace.pack.estimatedTokens}
          includedCount={workspace.pack.includedPaths.length}
          trimmedCount={workspace.pack.trimmedPaths.length}
          redactionCount={workspace.pack.redactionCount}
          onCopy={workspace.copyPack}
        />
      </main>
    </div>
  );
}
