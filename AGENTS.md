# Architecture rules
- People research response parsing lives in the worker-local research-response module, with schema validation, conservative truncation recovery, and invalid-field isolation; this preserves complete facts without manufacturing missing content or saving blank successes.
- Analysis translation uses a shared client hook and controls with an authenticated direct-provider function; translations are display-only, preserve non-text facts and citations, and never overwrite saved analyses.
