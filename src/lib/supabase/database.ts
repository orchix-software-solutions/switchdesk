export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";

export type Database = {
  public: {
    Tables: {
      projects: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          description: string | null;
          api_key: string;
          last_ticket_number: number;
          notify_new_tickets: boolean;
          logo_path: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          description?: string | null;
          api_key: string;
          last_ticket_number?: number;
          notify_new_tickets?: boolean;
          logo_path?: string | null;
          created_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          notify_new_tickets?: boolean;
          logo_path?: string | null;
        };
        Relationships: [];
      };
      api_secrets: {
        Row: {
          id: string;
          project_id: string;
          secret_hash: string;
          last_four: string;
          expires_at: string | null;
          last_used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          secret_hash: string;
          last_four: string;
          expires_at?: string | null;
          last_used_at?: string | null;
          created_at?: string;
        };
        Update: {
          expires_at?: string | null;
          last_used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "api_secrets_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_replies: {
        Row: {
          id: string;
          ticket_id: string;
          author: "owner" | "requester";
          internal: boolean;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          author?: "owner" | "requester";
          internal?: boolean;
          body: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      ticket_attachments: {
        Row: {
          id: string;
          ticket_id: string;
          reply_id: string | null;
          path: string;
          name: string;
          content_type: string;
          size: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          reply_id?: string | null;
          path: string;
          name: string;
          content_type: string;
          size: number;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      tickets: {
        Row: {
          id: string;
          project_id: string;
          number: number;
          subject: string;
          message: string;
          status: TicketStatus;
          priority: TicketPriority;
          requester_id: string | null;
          requester_name: string | null;
          requester_email: string;
          metadata: Json;
          idempotency_key: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          subject: string;
          message: string;
          status?: TicketStatus;
          priority?: TicketPriority;
          requester_id?: string | null;
          requester_name?: string | null;
          requester_email: string;
          metadata?: Json;
          idempotency_key?: string | null;
        };
        Update: {
          status?: TicketStatus;
          priority?: TicketPriority;
        };
        Relationships: [
          {
            foreignKeyName: "tickets_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      features: {
        Row: {
          id: string;
          owner_id: string;
          key: string;
          name: string;
          description: string | null;
          browser_visible: boolean;
          icon: string;
          created_at: string;
        };
        Insert: {
          owner_id: string;
          key: string;
          name: string;
          description?: string | null;
          browser_visible?: boolean;
          icon?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          browser_visible?: boolean;
          icon?: string;
        };
        Relationships: [];
      };
      feature_events: {
        Row: {
          id: string;
          owner_id: string;
          feature_id: string;
          feature_name: string;
          feature_key: string;
          project_id: string | null;
          action: "created" | "deleted" | "visibility" | "added" | "removed" | "switched";
          enabled: boolean | null;
          actor_id: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "feature_events_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      project_features: {
        Row: {
          project_id: string;
          feature_id: string;
          owner_id: string;
          enabled: boolean;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          feature_id: string;
          owner_id: string;
          enabled?: boolean;
        };
        Update: {
          enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "project_features_project_id_owner_id_fkey";
            columns: ["project_id", "owner_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "owner_id"];
          },
          {
            foreignKeyName: "project_features_feature_id_owner_id_fkey";
            columns: ["feature_id", "owner_id"];
            isOneToOne: false;
            referencedRelation: "features";
            referencedColumns: ["id", "owner_id"];
          },
        ];
      };
      api_usage: {
        Row: {
          project_id: string;
          minute: string;
          requests: number;
        };
        Insert: {
          project_id: string;
          minute: string;
          requests?: number;
        };
        Update: {
          requests?: number;
        };
        Relationships: [
          {
            foreignKeyName: "api_usage_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      rate_limit_hit: {
        Args: { p_project_id: string; p_limit?: number };
        Returns: { allowed: boolean; retry_after: number }[];
      };
      create_project: {
        Args: {
          p_owner_id: string;
          p_name: string;
          p_description: string | null;
          p_api_key: string;
          p_secret_hash: string;
          p_last_four: string;
        };
        Returns: Database["public"]["Tables"]["projects"]["Row"];
      };
      replace_secret: {
        Args: {
          p_owner_id: string;
          p_project_id: string;
          p_secret_hash: string;
          p_last_four: string;
          p_expire_old_now: boolean;
        };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
