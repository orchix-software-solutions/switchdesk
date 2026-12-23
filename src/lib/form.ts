export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  values?: Record<string, string>;
  done?: boolean;
  projectId?: string;
  projectName?: string;
  apiKey?: string;
  secret?: string;
};
