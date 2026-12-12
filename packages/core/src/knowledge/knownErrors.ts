import type { DiagnosisFix } from "../types.js";

export interface KnownErrorEntry {
  id: string;
  classKey: string;
  title: string;
  matchPatterns: readonly RegExp[];
  summary: string;
  whyItHappens: string;
  suggestedFixes: readonly DiagnosisFix[];
  isRootCauseLikely: boolean;
}

export const KNOWN_ERRORS: readonly KnownErrorEntry[] = [
  {
    id: "econnrefused",
    classKey: "ECONNREFUSED",
    title: "Connection Refused (Target Service Unreachable)",
    matchPatterns: [/\bECONNREFUSED\b/i, /connection refused/i],
    summary:
      "Your app tried to open a TCP connection to a database or backend service, and the target host actively refused the connection.",
    whyItHappens:
      "The database or dependency is not running yet, is listening on a different port/host, or a container/service firewall blocked access.",
    suggestedFixes: [
      {
        step: "Verify the target database or service is running and accepting TCP connections on the configured host and port.",
        command: "pg_isready -h 127.0.0.1 -p 5432"
      },
      {
        step: "Check that DATABASE_URL / host / port environment variables match the running service (especially localhost vs. service hostname in containers).",
        command: "echo \"$DATABASE_URL\""
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "enotfound",
    classKey: "ENOTFOUND",
    title: "DNS Hostname Not Found (ENOTFOUND)",
    matchPatterns: [/\bENOTFOUND\b/i, /getaddrinfo\s+ENOTFOUND/i, /could not translate host name/i],
    summary:
      "DNS resolution failed for a hostname your application tried to contact.",
    whyItHappens:
      "There is a typo in the hostname, the internal service name does not exist in this environment, or network DNS is unavailable.",
    suggestedFixes: [
      {
        step: "Inspect the hostname in your connection string or API URL for typos or leftover placeholder domains."
      },
      {
        step: "Confirm internal service discovery names are only used inside the private network where they resolve."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "etimedout",
    classKey: "ETIMEDOUT",
    title: "Network Connection Timed Out (ETIMEDOUT)",
    matchPatterns: [/\bETIMEDOUT\b/i, /\bESOCKETTIMEDOUT\b/i, /connect timed out/i],
    summary:
      "A network request or database connection received no response before the timeout expired.",
    whyItHappens:
      "Security groups/firewalls are dropping packets silently, the upstream server is overloaded, or TLS/VPC routing is misconfigured.",
    suggestedFixes: [
      {
        step: "Verify inbound firewall / IP allowlist rules on the target database or API allow traffic from your runtime."
      },
      {
        step: "Check whether the target service is healthy and not exhausting its connection pool."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "eaddrinuse",
    classKey: "EADDRINUSE",
    title: "Port Already in Use (EADDRINUSE)",
    matchPatterns: [/\bEADDRINUSE\b/i, /address already in use/i],
    summary:
      "The server could not bind to its port because another process is already listening on that port.",
    whyItHappens:
      "A previous dev server or background process is still running, or two services were configured to use the same PORT.",
    suggestedFixes: [
      {
        step: "Find and stop the existing process using the port, or start this service on a different PORT."
      },
      {
        step: "Ensure your shutdown handler closes the HTTP server cleanly on SIGINT/SIGTERM."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "eacces",
    classKey: "EACCES",
    title: "File or Port Permission Denied (EACCES)",
    matchPatterns: [/\bEACCES\b/i, /\bEPERM\b/i, /permission denied(?!\s*\(publickey\))/i],
    summary:
      "The operating system blocked reading/writing a file or binding to a privileged port.",
    whyItHappens:
      "A binary lacks execute permissions, a mounted volume is owned by root, or the app tried to bind to port 80/443 without privileges.",
    suggestedFixes: [
      {
        step: "Check file/directory ownership and permissions for the target path."
      },
      {
        step: "Use an unprivileged port (>= 1024) such as 3000 or 4000 behind a reverse proxy."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "enoent",
    classKey: "ENOENT",
    title: "Missing File or Directory (ENOENT)",
    matchPatterns: [/\bENOENT\b/i, /no such file or directory/i],
    summary:
      "Code tried to read or execute a file path that does not exist on disk.",
    whyItHappens:
      "A build step was skipped so dist/ artifacts are missing, the working directory differs from expectations, or a config file was not copied.",
    suggestedFixes: [
      {
        step: "Verify the file exists at the exact path relative to the process working directory."
      },
      {
        step: "Run your build step before starting the app so compiled output files exist."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "module-not-found",
    classKey: "MODULE_NOT_FOUND",
    title: "Node.js Module Not Found",
    matchPatterns: [
      /\bMODULE_NOT_FOUND\b/i,
      /\bERR_MODULE_NOT_FOUND\b/i,
      /Cannot find module\b/i,
      /Cannot find package\b/i
    ],
    summary:
      "Node.js or the bundler could not locate an imported package or relative file.",
    whyItHappens:
      "A dependency is in devDependencies instead of dependencies, node_modules is stale, or an ESM relative import is missing its extension or build output.",
    suggestedFixes: [
      {
        step: "Check whether the package is listed under dependencies (not only devDependencies) in package.json."
      },
      {
        step: "Run a fresh dependency install and verify local import paths and case sensitivity.",
        command: "npm install"
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "npm-eresolve",
    classKey: "NPM_ERESOLVE",
    title: "npm Peer Dependency Conflict (ERESOLVE)",
    matchPatterns: [/\bERESOLVE\b/i, /unable to resolve dependency tree/i],
    summary:
      "npm could not install packages because two dependencies require incompatible versions of a shared peer dependency.",
    whyItHappens:
      "A plugin or UI library expects an older or newer major version (for example React 18 vs React 19) than what your project declares.",
    suggestedFixes: [
      {
        step: "Upgrade or align the conflicting package versions shown under 'Found:' and 'Could not resolve dependency:'."
      },
      {
        step: "Only if versions are actually compatible at runtime, test installing with legacy peer resolution.",
        command: "npm install --legacy-peer-deps",
        caution: "May hide real major-version incompatibilities; verify runtime behavior."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "js-heap-oom",
    classKey: "JS_HEAP_OOM",
    title: "JavaScript Heap Out of Memory",
    matchPatterns: [
      /JavaScript heap out of memory/i,
      /Ineffective mark-compacts near heap limit/i,
      /Allocation failed - JavaScript heap/i
    ],
    summary:
      "Node.js exhausted V8's memory heap limit and crashed during garbage collection.",
    whyItHappens:
      "A large build (Vite/Webpack/TypeScript), huge in-memory file buffer, or unbounded array/map leak exceeded the container or Node heap cap.",
    suggestedFixes: [
      {
        step: "Check for unbounded buffers or recursive loops holding large objects in memory."
      },
      {
        step: "If a legitimate build needs more memory and the host RAM allows it, raise Node's heap limit.",
        command: "NODE_OPTIONS=--max-old-space-size=4096",
        caution: "Ensure your container or machine actually has enough physical RAM so the OS does not OOM-kill the process."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "exit-137-oom",
    classKey: "EXIT_137_OOM",
    title: "Process Killed by OS / Container Memory Limit (Exit 137)",
    matchPatterns: [
      /\bexit(?:ed)?\s+(?:with\s+)?(?:code|status)\s*137\b/i,
      /\bOOMKilled\b/i,
      /\bSIGKILL\b/i,
      /\bKilled\b/
    ],
    summary:
      "The operating system forcibly terminated the process with SIGKILL (exit code 137), most commonly due to exceeding container RAM limits.",
    whyItHappens:
      "Memory usage spiked past the container's cgroup limit (e.g., 512 MB free tier) during builds, concurrency bursts, or large payload processing.",
    suggestedFixes: [
      {
        step: "Inspect memory usage during startup/builds and stream large files instead of buffering them in RAM."
      },
      {
        step: "Lower worker concurrency or upgrade the container memory tier if the workload legitimately needs more RAM."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "pg-auth-failed",
    classKey: "PG_AUTH_FAILED",
    title: "PostgreSQL Password Authentication Failed",
    matchPatterns: [/password authentication failed for user/i, /\b28P01\b/],
    summary:
      "PostgreSQL rejected the database username or password.",
    whyItHappens:
      "The password in DATABASE_URL was rotated, URL-encoding is missing for special characters, or the app is pointing at the wrong database instance.",
    suggestedFixes: [
      {
        step: "Confirm the username and password in DATABASE_URL match your Postgres user credentials."
      },
      {
        step: "URL-encode special characters like @, :, #, or % inside the password portion of the connection string."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "pg-relation-missing",
    classKey: "PG_RELATION_MISSING",
    title: "PostgreSQL Table / Relation Does Not Exist",
    matchPatterns: [/relation\s+["']?[^\s"']+["']?\s+does not exist/i, /\b42P01\b/],
    summary:
      "A SQL query referenced a table or view that does not exist in the connected Postgres database.",
    whyItHappens:
      "Database migrations or schema SQL have not been executed on this database yet, or the app connected to the wrong schema/database.",
    suggestedFixes: [
      {
        step: "Run your SQL schema setup or migrations against the target database."
      },
      {
        step: "Verify DATABASE_URL points to the intended database name and schema."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "mongo-server-selection",
    classKey: "MONGO_SERVER_SELECTION",
    title: "MongoDB Server Selection Failed",
    matchPatterns: [/MongoServerSelectionError/i, /MongoNetworkError/i],
    summary:
      "The MongoDB driver could not connect to any server in the cluster before timing out.",
    whyItHappens:
      "The client IP is not allowlisted in MongoDB Atlas, the cluster is paused, or the SRV URI/credentials are invalid.",
    suggestedFixes: [
      {
        step: "Check your MongoDB network access / IP allowlist settings."
      },
      {
        step: "Verify the MongoDB connection string and cluster status."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "mysql-access-denied",
    classKey: "MYSQL_ACCESS_DENIED",
    title: "MySQL Access Denied",
    matchPatterns: [/\bER_ACCESS_DENIED_ERROR\b/i, /Access denied for user/i],
    summary:
      "MySQL rejected the login attempt for the specified user and host.",
    whyItHappens:
      "Incorrect password/username, or the MySQL user only has grants for 'localhost' rather than the app host.",
    suggestedFixes: [
      {
        step: "Check the MySQL username, password, and host grant permissions."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "cors-error",
    classKey: "CORS_ERROR",
    title: "CORS Policy Blocked Request",
    matchPatterns: [/Access-Control-Allow-Origin/i, /blocked by CORS policy/i, /\bCORS\b.*error/i],
    summary:
      "The browser blocked a cross-origin API request because the server's CORS headers did not permit the frontend origin.",
    whyItHappens:
      "CORS_ORIGIN on the backend does not exactly match the frontend URL (including https:// vs http:// and port, without a trailing slash).",
    suggestedFixes: [
      {
        step: "Set CORS_ORIGIN on the API server to the exact frontend origin (for example https://your-app.vercel.app)."
      },
      {
        step: "Ensure custom request headers (such as X-Device-Id or Authorization) are allowed by the CORS configuration."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "jwt-error",
    classKey: "JWT_ERROR",
    title: "JWT Validation Failed",
    matchPatterns: [/\bJsonWebTokenError\b/i, /\bTokenExpiredError\b/i, /jwt malformed/i, /invalid signature/i],
    summary:
      "JSON Web Token verification failed because the token is malformed, expired, or signed with a different secret.",
    whyItHappens:
      "JWT_SECRET differs across environments, the Authorization header sent 'Bearer undefined', or the token expired.",
    suggestedFixes: [
      {
        step: "Verify the signing secret matches between token issuer and verifier."
      },
      {
        step: "Check that the client is sending a valid non-empty token string."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "missing-env-var",
    classKey: "MISSING_ENV_VAR",
    title: "Missing Required Environment Variable",
    matchPatterns: [
      /Missing required environment variable/i,
      /Invalid environment configuration/i,
      /env(?:ironment)? variable .* (?:is )?(?:missing|not set|undefined|required)/i,
      /\bDATABASE_URL\b.*(?:not defined|undefined|missing)/i
    ],
    summary:
      "The application aborted during startup because a required environment variable was missing or invalid.",
    whyItHappens:
      "A variable present in local .env was not added to the hosting dashboard (Render, Vercel, Railway) or was misspelled.",
    suggestedFixes: [
      {
        step: "Add the missing environment variable(s) to your deployment dashboard or local .env file (compare against .env.example)."
      },
      {
        step: "Trigger a fresh deploy or restart the server so new env values take effect."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "typescript-error",
    classKey: "TYPESCRIPT_ERROR",
    title: "TypeScript Compilation Error",
    matchPatterns: [/error TS\d{4}:/i, /\bTS\d{4}:/],
    summary:
      "The TypeScript compiler rejected the build due to a type mismatch, missing module declaration, or strict-mode error.",
    whyItHappens:
      "A type changed without updating callers, strict null checks caught an unhandled undefined value, or an import path/type package is missing.",
    suggestedFixes: [
      {
        step: "Run the workspace typecheck locally to reproduce the exact TS error code and file line.",
        command: "npm run typecheck"
      },
      {
        step: "Fix the reported type mismatch or install missing @types/* declarations before redeploying."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "unexpected-token-html",
    classKey: "UNEXPECTED_TOKEN_HTML",
    title: "Received HTML Instead of JSON (Unexpected token '<')",
    matchPatterns: [/Unexpected token\s*['"]?<['"]?/i, /is not valid JSON/i],
    summary:
      "JSON.parse failed because the response started with '<' (an HTML error page or index.html) instead of JSON.",
    whyItHappens:
      "The frontend called the wrong API base URL, hit a 404/502 HTML page, or VITE_API_BASE_URL is unset so requests fell back to the static site host.",
    suggestedFixes: [
      {
        step: "Check the failing request URL and HTTP status in browser DevTools Network tab."
      },
      {
        step: "Verify VITE_API_BASE_URL points to your running API server and includes the /api prefix."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "undefined-property",
    classKey: "UNDEFINED_PROPERTY",
    title: "Null / Undefined Property Access (TypeError)",
    matchPatterns: [
      /Cannot read propert(?:y|ies) of undefined/i,
      /Cannot read propert(?:y|ies) of null/i,
      /Cannot destructure property .* of 'undefined'/i
    ],
    summary:
      "Code tried to read a property on a value that was undefined or null at runtime.",
    whyItHappens:
      "An API response, database query, or optional object was empty/missing and accessed without a guard or optional chaining.",
    suggestedFixes: [
      {
        step: "Inspect the top frame of the stack trace to see which variable was undefined."
      },
      {
        step: "Add an explicit null/undefined check or validate external data with Zod before accessing nested properties."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "window-not-defined",
    classKey: "WINDOW_NOT_DEFINED",
    title: "Browser Global Accessed on Server (window is not defined)",
    matchPatterns: [
      /ReferenceError:\s*window is not defined/i,
      /ReferenceError:\s*document is not defined/i,
      /ReferenceError:\s*localStorage is not defined/i
    ],
    summary:
      "Server-side or build-time Node execution ran code that references browser-only globals like window, document, or localStorage.",
    whyItHappens:
      "A component or library ran during SSR or static pre-rendering without guarding browser-only APIs inside useEffect or typeof window !== 'undefined'.",
    suggestedFixes: [
      {
        step: "Move window/document/localStorage access inside useEffect or guard with typeof window !== 'undefined'."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "python-module-not-found",
    classKey: "PYTHON_MODULE_NOT_FOUND",
    title: "Python Module Not Found",
    matchPatterns: [/ModuleNotFoundError:\s*No module named/i, /ImportError:\s*No module named/i],
    summary:
      "Python could not import a required package in the active virtual environment.",
    whyItHappens:
      "The dependency is missing from requirements.txt / pyproject.toml, or the app ran outside the virtual environment where packages were installed.",
    suggestedFixes: [
      {
        step: "Verify the missing package is listed in requirements.txt and installed in the active virtualenv."
      },
      {
        step: "Install dependencies in the target environment.",
        command: "pip install -r requirements.txt"
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "ssh-permission-denied",
    classKey: "SSH_PERMISSION_DENIED",
    title: "SSH Public Key Authentication Failed",
    matchPatterns: [/Permission denied \(publickey\)/i, /Host key verification failed/i],
    summary:
      "Git or SSH could not authenticate with the remote server using your SSH key.",
    whyItHappens:
      "The SSH agent does not have the right private key loaded, the public key is not added to the remote account, or deploy keys lack access.",
    suggestedFixes: [
      {
        step: "Confirm your SSH key is loaded in ssh-agent and registered on the remote host/repository."
      }
    ],
    isRootCauseLikely: true
  },
  {
    id: "tls-cert-error",
    classKey: "TLS_CERT_ERROR",
    title: "TLS / SSL Certificate Verification Failed",
    matchPatterns: [
      /\bSELF_SIGNED_CERT_IN_CHAIN\b/i,
      /\bUNABLE_TO_VERIFY_LEAF_SIGNATURE\b/i,
      /\bCERT_HAS_EXPIRED\b/i,
      /\bERR_TLS_CERT_ALTNAME_INVALID\b/i
    ],
    summary:
      "A secure HTTPS/TLS connection failed certificate verification.",
    whyItHappens:
      "A corporate proxy injects a custom CA, a server certificate expired, or a database/service uses a self-signed certificate.",
    suggestedFixes: [
      {
        step: "Check certificate expiration and hostname match on the target endpoint, or configure the trusted CA bundle via NODE_EXTRA_CA_CERTS."
      }
    ],
    isRootCauseLikely: true
  }
];

export function matchKnownError(text: string): KnownErrorEntry | undefined {
  for (const entry of KNOWN_ERRORS) {
    if (entry.matchPatterns.some((pattern) => pattern.test(text))) {
      return entry;
    }
  }
  return undefined;
}

export function getKnownErrorById(id: string | undefined): KnownErrorEntry | undefined {
  if (!id) return undefined;
  return KNOWN_ERRORS.find((entry) => entry.id === id);
}
