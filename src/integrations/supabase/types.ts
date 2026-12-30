export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_alerts: {
        Row: {
          details: string | null
          dedupe_key: string
          first_at: string
          id: string
          kind: string
          last_at: string
          message_en: string
          message_te: string
          occurrences: number
          resolved_at: string | null
          resolved_by: string | null
        }
        Insert: {
          details?: string | null
          dedupe_key: string
          first_at?: string
          id?: string
          kind: string
          last_at?: string
          message_en: string
          message_te: string
          occurrences?: number
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Update: {
          details?: string | null
          dedupe_key?: string
          first_at?: string
          id?: string
          kind?: string
          last_at?: string
          message_en?: string
          message_te?: string
          occurrences?: number
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Relationships: []
      }
      award_categories: {
        Row: {
          active: boolean
          created_at: string
          key: string
          label: string
          note: string | null
          prize_enabled: boolean
          prize_text: string | null
          sort: number
        }
        Insert: {
          active?: boolean
          created_at?: string
          key: string
          label: string
          note?: string | null
          prize_enabled?: boolean
          prize_text?: string | null
          sort?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          key?: string
          label?: string
          note?: string | null
          prize_enabled?: boolean
          prize_text?: string | null
          sort?: number
        }
        Relationships: []
      }
      invites: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          code: string
          created_at: string
          expires_at: string
          inviter_id: string
          phone: string
          profession: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          code: string
          created_at?: string
          expires_at?: string
          inviter_id: string
          phone: string
          profession: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          code?: string
          created_at?: string
          expires_at?: string
          inviter_id?: string
          phone?: string
          profession?: string
        }
        Relationships: []
      }
      india_numbers: {
        Row: { id: number; name: string; phone: string; category: string; town: string; address: string | null; place_cid: string | null; source: string; created_at: string }
        Insert: { id?: never; name: string; phone: string; category: string; town: string; address?: string | null; place_cid?: string | null; source?: string; created_at?: string }
        Update: { id?: never; name?: string; phone?: string; category?: string; town?: string; address?: string | null; place_cid?: string | null; source?: string; created_at?: string }
        Relationships: []
      }
      india_lookups: {
        Row: { id: number; lookup_key: string; found: number; status: string; created_at: string }
        Insert: { id?: never; lookup_key: string; found?: number; status?: string; created_at?: string }
        Update: { id?: never; lookup_key?: string; found?: number; status?: string; created_at?: string }
        Relationships: []
      }
      member_memories: {
        Row: { id: number; user_id: string; fact: string; created_at: string; last_asked_at: string | null }
        Insert: { id?: number; user_id: string; fact: string; created_at?: string; last_asked_at?: string | null }
        Update: { id?: number; user_id?: string; fact?: string; created_at?: string; last_asked_at?: string | null }
        Relationships: []
      }
      safety_flags: {
        Row: { id: number; user_id: string | null; name: string | null; phone: string | null; transcript: string; matched: string; source: string; created_at: string }
        Insert: { id?: number; user_id?: string | null; name?: string | null; phone?: string | null; transcript: string; matched: string; source?: string; created_at?: string }
        Update: { id?: number; user_id?: string | null; name?: string | null; phone?: string | null; transcript?: string; matched?: string; source?: string; created_at?: string }
        Relationships: []
      }
      login_issue_log: {
        Row: { code: string; created_at: string; email: string | null; host: string | null; id: number; phone: string | null; stage: string; user_id: string | null }
        Insert: { code: string; created_at?: string; email?: string | null; host?: string | null; id?: never; phone?: string | null; stage: string; user_id?: string | null }
        Update: { code?: string; created_at?: string; email?: string | null; host?: string | null; id?: never; phone?: string | null; stage?: string; user_id?: string | null }
        Relationships: []
      }
      phone_verifications: {
        Row: {
          phone: string
          provider: string
          user_id: string
          verified_at: string
        }
        Insert: {
          phone: string
          provider?: string
          user_id: string
          verified_at?: string
        }
        Update: {
          phone?: string
          provider?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      scheduled_whatsapp_campaigns: {
        Row: {
          created_at: string
          created_by: string
          failed_count: number
          finished_at: string | null
          id: string
          locked_until: string | null
          message: string
          next_index: number
          phones: string[]
          send_at: string
          sent_count: number
          skipped_count: number
          status: string
        }
        Insert: {
          created_at?: string
          created_by: string
          failed_count?: number
          finished_at?: string | null
          id?: string
          locked_until?: string | null
          message: string
          next_index?: number
          phones: string[]
          send_at: string
          sent_count?: number
          skipped_count?: number
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          failed_count?: number
          finished_at?: string | null
          id?: string
          locked_until?: string | null
          message?: string
          next_index?: number
          phones?: string[]
          send_at?: string
          sent_count?: number
          skipped_count?: number
          status?: string
        }
        Relationships: []
      }
      saved_contacts: {
        Row: { added_by: string; category: string; created_at: string; phone: string; source: string }
        Insert: { added_by: string; category: string; created_at?: string; phone: string; source: string }
        Update: { added_by?: string; category?: string; created_at?: string; phone?: string; source?: string }
        Relationships: []
      }
      whatsapp_opt_outs: {
        Row: { added_by: string | null; created_at: string; phone: string }
        Insert: { added_by?: string | null; created_at?: string; phone: string }
        Update: { added_by?: string | null; created_at?: string; phone?: string }
        Relationships: []
      }
      whatsapp_login_otps: {
        Row: {
          attempts: number
          code_hash: string
          expires_at: string
          phone: string
          sent_at: string
          window_count: number
          window_start: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          expires_at: string
          phone: string
          sent_at?: string
          window_count?: number
          window_start?: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          expires_at?: string
          phone?: string
          sent_at?: string
          window_count?: number
          window_start?: string
        }
        Relationships: []
      }
      village_listings: {
        Row: {
          active: boolean
          category: string
          claimed_at: string | null
          claimed_by: string | null
          consent: boolean
          contact_category: string | null
          created_at: string
          created_by: string | null
          district: string | null
          id: string
          kind: string
          name: string
          phone: string
          source: string
          town: string
          updated_at: string
          vehicle_type: string | null
        }
        Insert: {
          active?: boolean
          category: string
          consent: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          name: string
          phone: string
          town: string
          vehicle_type?: string | null
        }
        Update: {
          active?: boolean
          category?: string
          consent?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          phone?: string
          town?: string
          vehicle_type?: string | null
        }
        Relationships: []
      }
      award_entries: {
        Row: {
          about: string | null
          category: string
          created_at: string
          profession: string | null
          state: string
          town: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          about?: string | null
          category: string
          created_at?: string
          profession?: string | null
          state: string
          town?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          about?: string | null
          category?: string
          created_at?: string
          profession?: string | null
          state?: string
          town?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      award_votes: {
        Row: {
          category: string
          created_at: string
          device_id: string
          nominee_id: string
          voter_id: string
          voter_mobile: string
        }
        Insert: {
          category: string
          created_at?: string
          device_id: string
          nominee_id: string
          voter_id: string
          voter_mobile: string
        }
        Update: {
          category?: string
          created_at?: string
          device_id?: string
          nominee_id?: string
          voter_id?: string
          voter_mobile?: string
        }
        Relationships: []
      }
      referral_code_aliases: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vehicle_post_alt_paths: {
        Row: { km: number | null; minutes: number | null; path: number[]; post_id: string; rank: number; updated_at: string }
        Insert: { km?: number | null; minutes?: number | null; path: number[]; post_id: string; rank: number; updated_at?: string }
        Update: { km?: number | null; minutes?: number | null; path?: number[]; post_id?: string; rank?: number; updated_at?: string }
        Relationships: []
      }
      vehicle_post_paths: {
        Row: {
          alternates_checked: boolean
          km: number | null
          minutes: number | null
          path: number[]
          post_id: string
          updated_at: string
        }
        Insert: {
          alternates_checked?: boolean
          km?: number | null
          minutes?: number | null
          path: number[]
          post_id: string
          updated_at?: string
        }
        Update: {
          alternates_checked?: boolean
          km?: number | null
          minutes?: number | null
          path?: number[]
          post_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      aadhaar_checks: {
        Row: {
          checked_at: string
          name_matched: boolean
          note: string
          path: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          name_matched?: boolean
          note?: string
          path: string
          status?: string
          user_id: string
        }
        Update: {
          checked_at?: string
          name_matched?: boolean
          note?: string
          path?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aadhaar_checks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_blocks: {
        Row: {
          blocked_at: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_at?: string
          reason: string
          user_id: string
        }
        Update: {
          blocked_at?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_programs: {
        Row: {
          categories: string[]
          category: string
          completed_at: string
          member_kind: string
          occupation: string
          points_awarded: boolean
          referral_free_until: string | null
          referral_rewarded_at: string | null
          reminder_consent: boolean
          sharing_active: boolean
          sharing_started_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          categories?: string[]
          category: string
          completed_at?: string
          member_kind: string
          occupation: string
          points_awarded?: boolean
          referral_free_until?: string | null
          referral_rewarded_at?: string | null
          reminder_consent?: boolean
          sharing_active?: boolean
          sharing_started_at?: string | null
          user_id: string
        }
        Update: {
          categories?: string[]
          category?: string
          completed_at?: string
          member_kind?: string
          occupation?: string
          points_awarded?: boolean
          referral_free_until?: string | null
          referral_rewarded_at?: string | null
          reminder_consent?: boolean
          sharing_active?: boolean
          sharing_started_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_programs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      additional_phone_recipients: {
        Row: {
          created_at: string
          id: string
          owner_consent: boolean
          owner_id: string
          phone: string
          recipient_consent_at: string | null
          removed_at: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          owner_consent?: boolean
          owner_id: string
          phone: string
          recipient_consent_at?: string | null
          removed_at?: string | null
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          owner_consent?: boolean
          owner_id?: string
          phone?: string
          recipient_consent_at?: string | null
          removed_at?: string | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "additional_phone_recipients_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      additional_recipient_payments: {
        Row: {
          amount: number
          id: string
          message_id: string
          payer_id: string
          recipient_id: string
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          id?: string
          message_id: string
          payer_id: string
          recipient_id: string
          reference: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
        }
        Update: {
          amount?: number
          id?: string
          message_id?: string
          payer_id?: string
          recipient_id?: string
          reference?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "additional_recipient_payments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "additional_recipient_payments_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "additional_recipient_payments_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "additional_phone_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_activity_notices: {
        Row: {
          actor_id: string | null
          category: string
          created_at: string
          detail: string
          id: string
          is_read: boolean
          message: string
          post_id: string | null
          section: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          category?: string
          created_at?: string
          detail?: string
          id?: string
          is_read?: boolean
          message: string
          post_id?: string | null
          section?: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          category?: string
          created_at?: string
          detail?: string
          id?: string
          is_read?: boolean
          message?: string
          post_id?: string | null
          section?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_activity_notices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_call_signals: {
        Row: {
          call_id: string
          created_at: string
          id: number
          kind: string
          payload: NonNullable<Json>
          receiver_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          call_id: string
          created_at?: string
          id?: never
          kind: string
          payload?: NonNullable<Json>
          receiver_id: string
          sender_id: string
        }
        Update: {
          call_id?: string
          created_at?: string
          id?: never
          kind?: string
          payload?: NonNullable<Json>
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_call_signals_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "app_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      app_calls: {
        Row: {
          accepted_at: string | null
          callee_id: string
          caller_id: string
          created_at: string
          ended_at: string | null
          ended_by: string | null
          id: string
          video: boolean
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          callee_id: string
          caller_id: string
          created_at?: string
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          video?: boolean
        }
        Update: {
          accepted_at?: string | null
          callee_id?: string
          caller_id?: string
          created_at?: string
          ended_at?: string | null
          ended_by?: string | null
          id?: string
          video?: boolean
        }
        Relationships: []
      }
      contact_categories: {
        Row: { builtin: boolean; created_at: string; key: string; kind: string; label_en: string; label_te: string; sort_order: number; visible: boolean }
        ComputedFields: never
        Insert: { builtin?: boolean; created_at?: string; key: string; kind?: string; label_en?: string; label_te: string; sort_order?: number; visible?: boolean }
        Update: { builtin?: boolean; created_at?: string; key?: string; kind?: string; label_en?: string; label_te?: string; sort_order?: number; visible?: boolean }
        Relationships: []
      }
      directory_professions: {
        Row: { created_at: string; id: string; name_en: string; name_te: string; sort_order: number }
        ComputedFields: never
        Insert: { created_at?: string; id?: string; name_en?: string; name_te: string; sort_order?: number }
        Update: { created_at?: string; id?: string; name_en?: string; name_te?: string; sort_order?: number }
        Relationships: []
      }
      profile_roles: {
        Row: { builtin: boolean; created_at: string; id: string; kind: string; name_en: string; name_te: string; sort_order: number; value: string }
        ComputedFields: never
        Insert: { builtin?: boolean; created_at?: string; id?: string; kind: string; name_en?: string; name_te: string; sort_order?: number; value: string }
        Update: { builtin?: boolean; created_at?: string; id?: string; kind?: string; name_en?: string; name_te?: string; sort_order?: number; value?: string }
        Relationships: []
      }
      profile_categories: {
        Row: { category_group: string; created_at: string; id: string; name_en: string; name_te: string; sort_order: number; value: string }
        ComputedFields: never
        Insert: { category_group: string; created_at?: string; id?: string; name_en?: string; name_te: string; sort_order?: number; value: string }
        Update: { category_group?: string; created_at?: string; id?: string; name_en?: string; name_te?: string; sort_order?: number; value?: string }
        Relationships: []
      }
      app_categories: {
        Row: {
          builtin_key: string | null
          created_at: string
          icon: string
          id: string
          kind: string
          name_en: string
          name_te: string
          parent_id: string | null
          sort_order: number
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          builtin_key?: string | null
          created_at?: string
          icon?: string
          id?: string
          kind: string
          name_en?: string
          name_te: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
          visible?: boolean
        }
        Update: {
          builtin_key?: string | null
          created_at?: string
          icon?: string
          id?: string
          kind?: string
          name_en?: string
          name_te?: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      admin_plan_grants: {
        Row: { amount: number; ends_at: string; granted_by: string | null; id: string; revoked_at: string | null; starts_at: string; user_id: string }
        Insert: { amount: number; ends_at?: string; granted_by?: string | null; id?: string; revoked_at?: string | null; starts_at?: string; user_id: string }
        Update: { amount?: number; ends_at?: string; granted_by?: string | null; id?: string; revoked_at?: string | null; starts_at?: string; user_id?: string }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      approximate_route_alerts: {
        Row: {
          created_at: string
          id: string
          notification_id: string | null
          post_id: string
          processed_at: string | null
          route_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notification_id?: string | null
          post_id: string
          processed_at?: string | null
          route_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notification_id?: string | null
          post_id?: string
          processed_at?: string | null
          route_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approximate_route_alerts_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approximate_route_alerts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approximate_route_alerts_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "vehicle_route_preferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approximate_route_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bell_board_chat_pairs: {
        Row: {
          interest_id: string
          member_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          interest_id: string
          member_id: string
          owner_id: string
        }
        Update: {
          interest_id?: string
          member_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bell_board_chat_pairs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bell_board_chat_pairs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bell_group_bookings: {
        Row: {
          created_at: string
          group_id: string
          id: string
          requester_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bell_group_bookings_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "bell_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bell_group_bookings_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bell_group_members: {
        Row: {
          group_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bell_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "bell_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bell_group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bell_group_messages: {
        Row: {
          body: string
          created_at: string
          group_id: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          group_id: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bell_group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "bell_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bell_group_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bell_demand_points: {
        Row: { created_at: string; demand_id: string; from_lat: number; from_lng: number; road_km: number | null; to_lat: number; to_lng: number }
        Insert: { created_at?: string; demand_id: string; from_lat: number; from_lng: number; road_km?: number | null; to_lat: number; to_lng: number }
        Update: { created_at?: string; demand_id?: string; from_lat?: number; from_lng?: number; road_km?: number | null; to_lat?: number; to_lng?: number }
        Relationships: []
      }
      whatsapp_login_sessions: {
        Row: { code: string; confirmed_at: string | null; created_at: string; expires_at: string; phone: string | null; secret_hash: string; status: string; used_at: string | null; wa_name: string | null }
        Insert: { code: string; confirmed_at?: string | null; created_at?: string; expires_at?: string; phone?: string | null; secret_hash: string; status?: string; used_at?: string | null; wa_name?: string | null }
        Update: { code?: string; confirmed_at?: string | null; created_at?: string; expires_at?: string; phone?: string | null; secret_hash?: string; status?: string; used_at?: string | null; wa_name?: string | null }
        Relationships: []
      }
      bell_groups: {
        Row: {
          created_at: string
          entry_key: string
          expires_at: string
          id: string
          owner_id: string
          section: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_key: string
          expires_at?: string
          id?: string
          owner_id: string
          section: string
        }
        Update: {
          created_at?: string
          entry_key?: string
          expires_at?: string
          id?: string
          owner_id?: string
          section?: string
        }
        Relationships: [
          {
            foreignKeyName: "bell_groups_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          created_at: string
          id: string
          post_id: string | null
          reel_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          post_id?: string | null
          reel_id?: string | null
          user_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          post_id?: string | null
          reel_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_referral_board_notices: {
        Row: {
          day: string
          notification_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          notification_id?: string | null
          user_id: string
        }
        Update: {
          day?: string
          notification_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_referral_board_notices_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_referral_board_notices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_dismissals: {
        Row: {
          item_id: string
          kind: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          kind: string
          source?: string
          user_id: string
        }
        Update: {
          item_id?: string
          kind?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_dismissals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deferred_listing_notices: {
        Row: {
          available_at: string
          created_at: string
          id: string
          matched_post_id: string | null
          message: string
          notice_mode: string
          post_id: string | null
          processed_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available_at: string
          created_at?: string
          id?: string
          matched_post_id?: string | null
          message: string
          notice_mode: string
          post_id?: string | null
          processed_at?: string | null
          user_id: string
        }
        Update: {
          available_at?: string
          created_at?: string
          id?: string
          matched_post_id?: string | null
          message?: string
          notice_mode?: string
          post_id?: string | null
          processed_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deferred_listing_notices_matched_post_id_fkey"
            columns: ["matched_post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deferred_listing_notices_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deferred_listing_notices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      directed_bell_usage: {
        Row: {
          last_rang_at: string | null
          recipient_id: string
          rings: number
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          last_rang_at?: string | null
          recipient_id: string
          rings?: number
          sender_id: string
        }
        Update: {
          last_rang_at?: string | null
          recipient_id?: string
          rings?: number
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "directed_bell_usage_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "directed_bell_usage_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      discovery_categories: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          normalized_name: string | null
          section: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          normalized_name?: never
          section: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          normalized_name?: never
          section?: string
        }
        Relationships: []
      }
      evidence_content_registry: {
        Row: {
          created_at: string
          hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidence_content_registry_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      free_membership_months: {
        Row: {
          created_at: string
          ends_on: string
          id: string
          source: string
          starts_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on: string
          id?: string
          source: string
          starts_on: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_on?: string
          id?: string
          source?: string
          starts_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_membership_months_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      free_work_entries: {
        Row: {
          area: string
          category: string
          created_at: string
          id: string
          section: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area: string
          category: string
          created_at?: string
          id?: string
          section: string
          user_id: string
        }
        Update: {
          area?: string
          category?: string
          created_at?: string
          id?: string
          section?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_work_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      free_work_interests: {
        Row: {
          area: string
          category: string
          created_at: string
          entry_id: string
          id: string
          section: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area: string
          category: string
          created_at?: string
          entry_id: string
          id?: string
          section: string
          source: string
          user_id: string
        }
        Update: {
          area?: string
          category?: string
          created_at?: string
          entry_id?: string
          id?: string
          section?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_work_interests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      free_work_notice_queue: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          notification_id: string
          processed_at: string | null
          source: string
          subscription_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          notification_id?: string
          processed_at?: string | null
          source: string
          subscription_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          notification_id?: string
          processed_at?: string | null
          source?: string
          subscription_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_work_notice_queue_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "free_work_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "free_work_notice_queue_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      free_work_pairs: {
        Row: {
          created_at: string
          member_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          member_id: string
          owner_id: string
        }
        Update: {
          created_at?: string
          member_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "free_work_pairs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "free_work_pairs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_post_entitlements: {
        Row: {
          ends_at: string
          id: string
          payment_id: string
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ends_at: string
          id?: string
          payment_id: string
          starts_at: string
          user_id: string
        }
        Update: {
          ends_at?: string
          id?: string
          payment_id?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_post_entitlements_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "membership_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_post_entitlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_post_uses: {
        Row: {
          created_at: string
          entitlement_id: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entitlement_id: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          entitlement_id?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_post_uses_entitlement_id_fkey"
            columns: ["entitlement_id"]
            isOneToOne: false
            referencedRelation: "job_post_entitlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_post_uses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          id: string
          post_id: string | null
          reel_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id?: string | null
          reel_id?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string | null
          reel_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
        ]
      }
      main_bell_actions: {
        Row: {
          source: string
          target_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          source: string
          target_id: string
          user_id: string
        }
        Update: {
          source?: string
          target_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "main_bell_actions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      main_bell_runs: {
        Row: {
          attempts: number
          available_at: string
          completed_at: string | null
          last_error: string | null
          requested_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          completed_at?: string | null
          last_error?: string | null
          requested_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          available_at?: string
          completed_at?: string | null
          last_error?: string | null
          requested_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "main_bell_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_access: {
        Row: {
          ends_at: string
          feature_scope: string
          granted_by: string | null
          id: string
          request_id: string | null
          revoked_at: string | null
          source: string
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ends_at?: string
          feature_scope?: string
          granted_by?: string | null
          id?: string
          request_id?: string | null
          revoked_at?: string | null
          source: string
          starts_at?: string
          user_id: string
        }
        Update: {
          ends_at?: string
          feature_scope?: string
          granted_by?: string | null
          id?: string
          request_id?: string | null
          revoked_at?: string | null
          source?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_access_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "membership_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_payments: {
        Row: {
          admin_note: string
          amount: number
          created_at: string
          id: string
          membership_type: string
          referral_numbers: string[]
          reviewed_at: string | null
          status: string
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          amount?: number
          created_at?: string
          id?: string
          membership_type?: string
          referral_numbers?: string[]
          reviewed_at?: string | null
          status?: string
          transaction_id: string
          user_id: string
        }
        Update: {
          admin_note?: string
          amount?: number
          created_at?: string
          id?: string
          membership_type?: string
          referral_numbers?: string[]
          reviewed_at?: string | null
          status?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: []
      }
      membership_requests: {
        Row: {
          amount: number
          id: string
          message_id: string
          note: string
          payer_id: string
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
          user_id: string
          vehicle_plan_months: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          message_id: string
          note?: string
          payer_id: string
          reference: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          user_id: string
          vehicle_plan_months?: number
        }
        Update: {
          amount?: number
          id?: string
          message_id?: string
          note?: string
          payer_id?: string
          reference?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          user_id?: string
          vehicle_plan_months?: number
        }
        Relationships: [
          {
            foreignKeyName: "membership_requests_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_requests_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          app_call_id: string | null
          body: string
          call_event: string | null
          chat_phone: string
          created_at: string
          id: string
          image_path: string
          is_auto: boolean
          needs_admin: boolean
          post_id: string | null
          receiver_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          app_call_id?: string | null
          body: string
          call_event?: string | null
          chat_phone?: string
          created_at?: string
          id?: string
          image_path?: string
          is_auto?: boolean
          needs_admin?: boolean
          post_id?: string | null
          receiver_id: string
          sender_id: string
        }
        Update: {
          app_call_id?: string | null
          body?: string
          call_event?: string | null
          chat_phone?: string
          created_at?: string
          id?: string
          image_path?: string
          is_auto?: boolean
          needs_admin?: boolean
          post_id?: string | null
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_post_periods: {
        Row: {
          ends_at: string
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ends_at: string
          starts_at: string
          user_id: string
        }
        Update: {
          ends_at?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monthly_post_periods_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_post_usage: {
        Row: {
          module_scope: string
          post_id: string
          used_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          module_scope?: string
          post_id: string
          used_at?: string
          user_id: string
        }
        Update: {
          module_scope?: string
          post_id?: string
          used_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monthly_post_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_panchang_log: {
        Row: { created_at: string; day: string; user_id: string }
        ComputedFields: never
        Insert: { created_at?: string; day: string; user_id: string }
        Update: { created_at?: string; day?: string; user_id?: string }
        Relationships: []
      }
      horoscope_requests: {
        Row: { access: string; attempts: number; birth_date: string; birth_place: string | null; birth_time: string | null; created_at: string; full_name: string; id: string; language: string; phone: string; price: number; rashi: string | null; report: string | null; screenshot_path: string | null; sent_at: string | null; status: string; question: string | null; influence: string | null; remedies_status: string; remedies_price: number | null; remedies_paid_at: string | null; remedies: string | null; followups: number; access_key: string; wa_full_sent: boolean; remedies_screenshot_path: string | null; question_credits: number; question_packs: number; question_screenshot_path: string | null; qa: Json; }
        ComputedFields: never
        Insert: { access: string; attempts?: number; birth_date: string; birth_place?: string | null; birth_time?: string | null; created_at?: string; full_name: string; id?: string; language?: string; phone: string; price: number; rashi?: string | null; report?: string | null; screenshot_path?: string | null; sent_at?: string | null; status?: string; question?: string | null; influence?: string | null; remedies_status?: string; remedies_price?: number | null; remedies_paid_at?: string | null; remedies?: string | null; followups?: number; access_key?: string; wa_full_sent?: boolean; remedies_screenshot_path?: string | null; question_credits?: number; question_packs?: number; question_screenshot_path?: string | null; qa?: Json; }
        Update: { access?: string; attempts?: number; birth_date?: string; birth_place?: string | null; birth_time?: string | null; created_at?: string; full_name?: string; id?: string; language?: string; phone?: string; price?: number; rashi?: string | null; report?: string | null; screenshot_path?: string | null; sent_at?: string | null; status?: string; question?: string | null; influence?: string | null; remedies_status?: string; remedies_price?: number | null; remedies_paid_at?: string | null; remedies?: string | null; followups?: number; access_key?: string; wa_full_sent?: boolean; remedies_screenshot_path?: string | null; question_credits?: number; question_packs?: number; question_screenshot_path?: string | null; qa?: Json; }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          daily_panchang: boolean
          vehicle_bell_sound: boolean
          always_on: boolean
          daily_limit: number | null
          enabled: boolean
          quiet_end: string | null
          quiet_start: string | null
          timezone: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          daily_panchang?: boolean
          vehicle_bell_sound?: boolean
          always_on?: boolean
          daily_limit?: number | null
          enabled?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
          timezone?: string
          user_id: string
        }
        Update: {
          daily_panchang?: boolean
          vehicle_bell_sound?: boolean
          always_on?: boolean
          daily_limit?: number | null
          enabled?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
          timezone?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      org_chat_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          member_id: string
          sender: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          member_id: string
          sender: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          member_id?: string
          sender?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          daily_panchang: boolean
          org_chat_member: string | null
          booking_notice: boolean
          live_trip: string | null
          number_request: string | null
          admin_bell: boolean
          return_route_post: string | null
          app_call_id: string | null
          bell_actor: string | null
          bell_demand: string | null
          call_event: string | null
          chat_message_id: string | null
          community_ask: string | null
          community_ready: string | null
          return_broadcast: string | null
          created_at: string
          id: string
          is_read: boolean
          matched_post_id: string | null
          message: string
          post_id: string | null
          user_id: string
          vehicle_bell: boolean
        }
        ComputedFields: never
        Insert: {
          daily_panchang?: boolean
          org_chat_member?: string | null
          booking_notice?: boolean
          live_trip?: string | null
          admin_bell?: boolean
          return_route_post?: string | null
          app_call_id?: string | null
          bell_actor?: string | null
          bell_demand?: string | null
          call_event?: string | null
          chat_message_id?: string | null
          community_ask?: string | null
          community_ready?: string | null
          return_broadcast?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          matched_post_id?: string | null
          message: string
          post_id?: string | null
          user_id: string
          vehicle_bell?: boolean
        }
        Update: {
          daily_panchang?: boolean
          org_chat_member?: string | null
          booking_notice?: boolean
          live_trip?: string | null
          admin_bell?: boolean
          return_route_post?: string | null
          app_call_id?: string | null
          bell_actor?: string | null
          bell_demand?: string | null
          call_event?: string | null
          chat_message_id?: string | null
          community_ask?: string | null
          community_ready?: string | null
          return_broadcast?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          matched_post_id?: string | null
          message?: string
          post_id?: string | null
          user_id?: string
          vehicle_bell?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "notifications_chat_message_id_fkey"
            columns: ["chat_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_matched_post_id_fkey"
            columns: ["matched_post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_requests: {
        Row: {
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          phone: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          phone: string
          status?: string
        }
        Update: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          phone?: string
          status?: string
        }
        Relationships: []
      }
      payment_image_checks: {
        Row: {
          created_at: string
          entered_upi: string
          match_status: string
          message_id: string
          observed_upi: string
          observed_utr: string
          payer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entered_upi: string
          match_status: string
          message_id: string
          observed_upi: string
          observed_utr: string
          payer_id: string
        }
        Update: {
          created_at?: string
          entered_upi?: string
          match_status?: string
          message_id?: string
          observed_upi?: string
          observed_utr?: string
          payer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_image_checks_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_image_checks_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_entry_requests: {
        Row: {
          account_id: string | null
          created_at: string
          device_hash: string
          id: string
          phone: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          device_hash: string
          id?: string
          phone: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          device_hash?: string
          id?: string
          phone?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: []
      }
      post_bell_interests: {
        Row: {
          area: string
          created_at: string
          id: string
          need: string
          post_id: string
          section: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area: string
          created_at?: string
          id?: string
          need: string
          post_id: string
          section: string
          user_id: string
        }
        Update: {
          area?: string
          created_at?: string
          id?: string
          need?: string
          post_id?: string
          section?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_bell_interests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_chat_pairs: {
        Row: {
          created_at: string
          member_id: string
          owner_id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          member_id: string
          owner_id: string
          post_id: string
        }
        Update: {
          created_at?: string
          member_id?: string
          owner_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_chat_pairs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_chat_pairs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_chat_pairs_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_sharing_evidence: {
        Row: {
          admin_note: string
          content_hashes: string[]
          created_at: string
          expires_at: string
          id: string
          paths: string[]
          post_id: string
          purpose: string
          reviewed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          content_hashes?: string[]
          created_at?: string
          expires_at?: string
          id?: string
          paths: string[]
          post_id: string
          purpose: string
          reviewed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          admin_note?: string
          content_hashes?: string[]
          created_at?: string
          expires_at?: string
          id?: string
          paths?: string[]
          post_id?: string
          purpose?: string
          reviewed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_sharing_evidence_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_sharing_evidence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_live_locations: {
        Row: {
          active: boolean
          driver_id: string
          latitude: number
          longitude: number
          moved_at: string
          post_id: string
          start_notified: boolean
          started_at: string
          stop_alerted_at: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          driver_id: string
          latitude: number
          longitude: number
          moved_at?: string
          post_id: string
          start_notified?: boolean
          started_at?: string
          stop_alerted_at?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          driver_id?: string
          latitude?: number
          longitude?: number
          moved_at?: string
          post_id?: string
          start_notified?: boolean
          started_at?: string
          stop_alerted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      posts: {
        Row: {
          area_scope: string
          capacity_tons: number | null
          category: string | null
          contact_phone: string | null
          created_at: string
          description: string | null
          district: string
          driver_name: string
          from_place: string | null
          goods_type: string | null
          id: string
          job_expires_at: string | null
          kind: string
          location: string | null
          module: string
          public_brand: string
          public_photo: string
          salary: string | null
          service_type: string
          show_contact: boolean
          skill: string | null
          state: string
          status: string
          title: string
          to_place: string | null
          trip_date: string | null
          user_id: string
          vehicle_name: string
          vehicle_number: string
          vehicle_photo_path: string
          vehicle_type: string | null
          visibility_notified_at: string | null
          visible_after: string | null
          is_goods_post: boolean | null
        }
        ComputedFields: "is_goods_post"
        Insert: {
          area_scope?: string
          capacity_tons?: number | null
          category?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          district?: string
          driver_name?: string
          from_place?: string | null
          goods_type?: string | null
          id?: string
          job_expires_at?: string | null
          kind: string
          location?: string | null
          module: string
          public_brand?: string
          public_photo?: string
          salary?: string | null
          service_type?: string
          show_contact?: boolean
          skill?: string | null
          state?: string
          status?: string
          title?: string
          to_place?: string | null
          trip_date?: string | null
          user_id: string
          vehicle_name?: string
          vehicle_number?: string
          vehicle_photo_path?: string
          vehicle_type?: string | null
          visibility_notified_at?: string | null
          visible_after?: string | null
        }
        Update: {
          area_scope?: string
          capacity_tons?: number | null
          category?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          district?: string
          driver_name?: string
          from_place?: string | null
          goods_type?: string | null
          id?: string
          job_expires_at?: string | null
          kind?: string
          location?: string | null
          module?: string
          public_brand?: string
          public_photo?: string
          salary?: string | null
          service_type?: string
          show_contact?: boolean
          skill?: string | null
          state?: string
          status?: string
          title?: string
          to_place?: string | null
          trip_date?: string | null
          user_id?: string
          vehicle_name?: string
          vehicle_number?: string
          vehicle_photo_path?: string
          vehicle_type?: string | null
          visibility_notified_at?: string | null
          visible_after?: string | null
        }
        Relationships: []
      }
      prime99_payments: {
        Row: {
          alerts_start_at: string | null
          amount: number
          ends_at: string | null
          id: string
          payable_amount: number
          payment_purpose: string
          plan_months: number
          received_at: string | null
          reference: string
          review_note: string
          reviewed_by: string | null
          status: string
          submitted_at: string
          used_post_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alerts_start_at?: string | null
          amount?: number
          ends_at?: string | null
          id?: string
          payable_amount?: number
          payment_purpose?: string
          plan_months?: number
          received_at?: string | null
          reference: string
          review_note?: string
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          used_post_id?: string | null
          user_id: string
        }
        Update: {
          alerts_start_at?: string | null
          amount?: number
          ends_at?: string | null
          id?: string
          payable_amount?: number
          payment_purpose?: string
          plan_months?: number
          received_at?: string | null
          reference?: string
          review_note?: string
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          used_post_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prime99_payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_phone_changes: {
        Row: {
          changed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          user_id: string
        }
        Update: {
          changed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_phone_changes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          email: string | null
          bell_activated_at: string | null
          created_at: string
          free_months: number
          full_name: string
          gender: string | null
          hide_name: boolean
          hide_phone: boolean
          hide_photo: boolean
          id: string
          is_prime: boolean
          location: string
          no_number_requests: boolean
          phone: string
          photo_path: string
          prime_until: string | null
          public_bell_consent: boolean
          public_brand: string
          public_photo: string
          public_place: string | null
          referral_code: string | null
          referred_at: string | null
          referred_by: string | null
          show_public: boolean
          work_category: string | null
          vehicle_number: string | null
          regular_tons: number | null
        }
        ComputedFields: never
        Insert: {
          email?: string | null
          bell_activated_at?: string | null
          created_at?: string
          free_months?: number
          full_name?: string
          gender?: string | null
          hide_name?: boolean
          hide_phone?: boolean
          hide_photo?: boolean
          id: string
          is_prime?: boolean
          location?: string
          phone?: string
          photo_path?: string
          prime_until?: string | null
          public_bell_consent?: boolean
          public_brand?: string
          public_photo?: string
          referral_code?: string | null
          referred_at?: string | null
          referred_by?: string | null
          show_public?: boolean
          work_category?: string | null
          vehicle_number?: string | null
          regular_tons?: number | null
        }
        Update: {
          email?: string | null
          bell_activated_at?: string | null
          created_at?: string
          free_months?: number
          full_name?: string
          gender?: string | null
          hide_name?: boolean
          hide_phone?: boolean
          hide_photo?: boolean
          id?: string
          is_prime?: boolean
          location?: string
          phone?: string
          photo_path?: string
          prime_until?: string | null
          public_bell_consent?: boolean
          public_brand?: string
          public_photo?: string
          referral_code?: string | null
          referred_at?: string | null
          referred_by?: string | null
          show_public?: boolean
          work_category?: string | null
          vehicle_number?: string | null
          regular_tons?: number | null
        }
        Relationships: []
      }
      program_evidence: {
        Row: {
          created_at: string
          expires_at: string
          hashes: string[]
          id: string
          paths: string[]
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          hashes: string[]
          id?: string
          paths: string[]
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          hashes?: string[]
          id?: string
          paths?: string[]
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_evidence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      program_reminders: {
        Row: {
          day: string
          notification_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          notification_id?: string | null
          user_id: string
        }
        Update: {
          day?: string
          notification_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_reminders_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_contact_batches: {
        Row: {
          created_at: string
          id: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_contact_batches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_contacts: {
        Row: {
          batch_id: string
          consent_confirmed: boolean
          id: string
          mobile: string
          service: string
          town: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          consent_confirmed: boolean
          id?: string
          mobile: string
          service: string
          town: string
          user_id: string
        }
        Update: {
          batch_id?: string
          consent_confirmed?: boolean
          id?: string
          mobile?: string
          service?: string
          town?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_contacts_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "provider_contact_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_contacts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_deliveries: {
        Row: {
          attempts: number
          available_at: string
          device_id: string
          id: string
          notification_id: string
          provider_status: number | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          device_id: string
          id?: string
          notification_id: string
          provider_status?: number | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          available_at?: string
          device_id?: string
          id?: string
          notification_id?: string
          provider_status?: number | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_deliveries_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "push_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_deliveries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_devices: {
        Row: {
          id: string
          sound_enabled: boolean
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          sound_enabled?: boolean
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          sound_enabled?: boolean
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reel_battle_votes: {
        Row: {
          battle_id: string
          created_at: string
          reel_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          battle_id: string
          created_at?: string
          reel_id: string
          user_id?: string
        }
        Update: {
          battle_id?: string
          created_at?: string
          reel_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reel_battle_votes_battle_id_fkey"
            columns: ["battle_id"]
            isOneToOne: false
            referencedRelation: "reels_battle"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reel_battle_votes_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
        ]
      }
      reels: {
        Row: {
          caption: string
          created_at: string
          id: string
          published: boolean
          user_id: string
          video_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          id?: string
          published?: boolean
          user_id?: string
          video_path: string
        }
        Update: {
          caption?: string
          created_at?: string
          id?: string
          published?: boolean
          user_id?: string
          video_path?: string
        }
        Relationships: []
      }
      reels_battle: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          reel_a: string
          reel_b: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          reel_a: string
          reel_b: string
          title: string
          user_id?: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          reel_a?: string
          reel_b?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reels_battle_reel_a_fkey"
            columns: ["reel_a"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reels_battle_reel_b_fkey"
            columns: ["reel_b"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_board_consent: {
        Row: {
          display_name: string
          district: string
          district_group: string
          photo_consent: boolean
          published: boolean
          region: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_name?: string
          district?: string
          district_group?: string
          photo_consent?: boolean
          published?: boolean
          region?: string
          user_id: string
        }
        Update: {
          display_name?: string
          district?: string
          district_group?: string
          photo_consent?: boolean
          published?: boolean
          region?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_board_consent_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_cash_receipts: {
        Row: {
          amount_paise: number
          confirmed_by: string
          id: string
          received_at: string
          reference: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          confirmed_by: string
          id?: string
          received_at?: string
          reference: string
          user_id: string
        }
        Update: {
          amount_paise?: number
          confirmed_by?: string
          id?: string
          received_at?: string
          reference?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_cash_receipts_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_cash_receipts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_cash_rewards: {
        Row: {
          amount_paise: number
          created_at: string
          receipt_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          created_at?: string
          receipt_id: string
          user_id: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          receipt_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_cash_rewards_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: true
            referencedRelation: "referral_cash_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_cash_rewards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_invitee_rewards: {
        Row: {
          amount_paise: number
          created_at: string
          receipt_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          created_at?: string
          receipt_id: string
          user_id: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          receipt_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_invitee_rewards_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: true
            referencedRelation: "referral_cash_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_invitee_rewards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_prize_payouts: {
        Row: {
          paid_at: string
          receipt_id: string
          recorded_by: string
          reference: string
        }
        ComputedFields: never
        Insert: {
          paid_at?: string
          receipt_id: string
          recorded_by: string
          reference: string
        }
        Update: {
          paid_at?: string
          receipt_id?: string
          recorded_by?: string
          reference?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_prize_payouts_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: true
            referencedRelation: "referral_cash_rewards"
            referencedColumns: ["receipt_id"]
          },
        ]
      }
      referral_vip_campaign: {
        Row: {
          details_at: string
          event_label: string
          id: boolean
          started_at: string
        }
        ComputedFields: never
        Insert: {
          details_at?: string
          event_label?: string
          id?: boolean
          started_at?: string
        }
        Update: {
          details_at?: string
          event_label?: string
          id?: boolean
          started_at?: string
        }
        Relationships: []
      }
      referral_vip_joins: {
        Row: {
          joined_at: string
          joined_user: string
          referrer_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          joined_user: string
          referrer_id: string
        }
        Update: {
          joined_at?: string
          joined_user?: string
          referrer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_vip_joins_joined_user_fkey"
            columns: ["joined_user"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_vip_joins_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_vip_notice_state: {
        Row: {
          signature: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          signature: string
          user_id: string
        }
        Update: {
          signature?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_vip_notice_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_wallets: {
        Row: {
          points: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          points?: number
          user_id: string
        }
        Update: {
          points?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_chat_pairs: {
        Row: {
          created_at: string
          member_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          member_id: string
          owner_id: string
        }
        Update: {
          created_at?: string
          member_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_chat_pairs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_chat_pairs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "service_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      service_chat_presence: {
        Row: {
          member_id: string
          member_opened: boolean
          owner_id: string
          owner_opened: boolean
        }
        ComputedFields: never
        Insert: {
          member_id: string
          member_opened?: boolean
          owner_id: string
          owner_opened?: boolean
        }
        Update: {
          member_id?: string
          member_opened?: boolean
          owner_id?: string
          owner_opened?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "service_chat_presence_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_chat_presence_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_likes: {
        Row: {
          profile_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          profile_id: string
          user_id: string
        }
        Update: {
          profile_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_likes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "service_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      service_photos: {
        Row: {
          caption: string
          id: string
          path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          id?: string
          path: string
          user_id: string
        }
        Update: {
          caption?: string
          id?: string
          path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_photos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "service_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      service_priority_applications: {
        Row: {
          applied_at: string
          area: string
          category: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          area: string
          category: string
          user_id: string
        }
        Update: {
          applied_at?: string
          area?: string
          category?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_priority_applications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_profiles: {
        Row: {
          bio: string
          category: string
          display_name: string
          photo_path: string
          published: boolean
          service: string
          town: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string
          category?: string
          display_name?: string
          photo_path?: string
          published?: boolean
          service?: string
          town?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string
          category?: string
          display_name?: string
          photo_path?: string
          published?: boolean
          service?: string
          town?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_request_pairs: {
        Row: {
          member_id: string
          owner_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          member_id: string
          owner_id: string
          request_id: string
        }
        Update: {
          member_id?: string
          owner_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_request_pairs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_request_pairs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_request_pairs_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_requests: {
        Row: {
          area: string
          created_at: string
          id: string
          service: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area: string
          created_at?: string
          id?: string
          service: string
          user_id: string
        }
        Update: {
          area?: string
          created_at?: string
          id?: string
          service?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_reviews: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          profile_id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          profile_id: string
          rating: number
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          profile_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_reviews_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "service_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      service_views: {
        Row: {
          day: string
          profile_id: string
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          profile_id: string
          visitor_hash: string
        }
        Update: {
          day?: string
          profile_id?: string
          visitor_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_views_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "service_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      sharing_claims: {
        Row: {
          admin_note: string
          created_at: string
          evidence_paths: string[]
          id: string
          reviewed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          created_at?: string
          evidence_paths: string[]
          id?: string
          reviewed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          admin_note?: string
          created_at?: string
          evidence_paths?: string[]
          id?: string
          reviewed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sharing_claims_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_cleanup_queue: {
        Row: {
          bucket: string
          created_at: string
          id: string
          prefix: string
          processed_at: string | null
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          id?: string
          prefix: string
          processed_at?: string | null
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: string
          prefix?: string
          processed_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicle_availability: {
        Row: {
          available: boolean
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available?: boolean
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          available?: boolean
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_availability_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_availability_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_availability_requests: {
        Row: {
          created_at: string
          id: string
          notified_at: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notified_at?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notified_at?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_availability_requests_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_availability_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_bell_demands: {
        Row: {
          trip_date: string | null
          category: string
          display_name: string
          from_place: string
          id: string
          post_id: string | null
          rang_at: string
          to_place: string
          user_id: string
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          trip_date?: string | null
          category: string
          display_name: string
          from_place: string
          id?: string
          post_id?: string | null
          rang_at?: string
          to_place: string
          user_id: string
          vehicle_type: string
        }
        Update: {
          trip_date?: string | null
          category?: string
          display_name?: string
          from_place?: string
          id?: string
          post_id?: string | null
          rang_at?: string
          to_place?: string
          user_id?: string
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_bell_demands_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_demand_chat_pairs: {
        Row: {
          board_rang_at: string | null
          created_at: string
          demand_id: string
          member_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          board_rang_at?: string | null
          created_at?: string
          demand_id: string
          member_id: string
          owner_id: string
        }
        Update: {
          board_rang_at?: string | null
          created_at?: string
          demand_id?: string
          member_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_demand_chat_pairs_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "vehicle_bell_demands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_demand_chat_pairs_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_demand_chat_pairs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_post_points: {
        Row: {
          created_at: string
          from_lat: number
          from_lng: number
          post_id: string
          to_lat: number
          to_lng: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_lat: number
          from_lng: number
          post_id: string
          to_lat: number
          to_lng: number
          user_id: string
        }
        Update: {
          created_at?: string
          from_lat?: number
          from_lng?: number
          post_id?: string
          to_lat?: number
          to_lng?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_post_points_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_post_points_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_route_points: {
        Row: {
          from_lat: number
          from_lng: number
          route_id: string
          to_lat: number
          to_lng: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          from_lat: number
          from_lng: number
          route_id: string
          to_lat: number
          to_lng: number
          user_id: string
        }
        Update: {
          from_lat?: number
          from_lng?: number
          route_id?: string
          to_lat?: number
          to_lng?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_route_points_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: true
            referencedRelation: "vehicle_route_preferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_route_points_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_route_preferences: {
        Row: {
          capacity_tons: number | null
          created_at: string
          enabled: boolean
          from_place: string
          id: string
          radius_percent: number
          to_place: string
          user_id: string
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          capacity_tons?: number | null
          created_at?: string
          enabled?: boolean
          from_place: string
          id?: string
          radius_percent?: number
          to_place: string
          user_id: string
          vehicle_type?: string
        }
        Update: {
          capacity_tons?: number | null
          created_at?: string
          enabled?: boolean
          from_place?: string
          id?: string
          radius_percent?: number
          to_place?: string
          user_id?: string
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_route_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_winners: {
        Row: {
          created_at: string
          display_name: string
          joins: number
          paid: number
          percent: number
          photo_path: string
          region: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          joins: number
          paid: number
          percent: number
          photo_path: string
          region: string
          user_id: string
          week_start: string
        }
        Update: {
          created_at?: string
          display_name?: string
          joins?: number
          paid?: number
          percent?: number
          photo_path?: string
          region?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_winners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      dispatch_daily_panchang: { Args: { _day: string; _message: string }; Returns: number }
      bell_board_trip_customer: { Args: { _driver: string; _customer: string }; Returns: boolean }
      live_trip_customers: {
        Args: { _post: string }
        Returns: { user_id: string; to_place: string | null; to_lat: number | null; to_lng: number | null; via: string }[]
      }
      my_trip_destination: {
        Args: { _post: string }
        Returns: { to_place: string | null; to_lat: number | null; to_lng: number | null }[]
      }
      vehicle_owner_cards: { Args: { _posts: string[] }; Returns: { full_name: string; owner_id: string; phone: string; photo: string; post_id: string }[] }
      notice_sound: { Args: { _notice: string }; Returns: string }
      notice_urgent: { Args: { _notice: string }; Returns: boolean }
      call_overrides_choices: { Args: { _call: string }; Returns: boolean }
      notify_route_owners: { Args: { _demand: string; _from_lat: number; _from_lng: number; _to_lat: number; _to_lng: number }; Returns: number }
      my_latest_vehicle_demand: { Args: Record<PropertyKey, never>; Returns: string | null }
      plan_tier: { Args: { _user: string }; Returns: string }
      area_pioneer_slots: { Args: { _town: string }; Returns: number }
      award_my_opportunity: { Args: Record<PropertyKey, never>; Returns: Json }
      dispatch_award_opportunity_notices: { Args: Record<PropertyKey, never>; Returns: number }
      founding_slots_left: { Args: Record<PropertyKey, never>; Returns: number }
      my_free_offers: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_add_village_listings: { Args: { _rows: Json }; Returns: number }
      admin_delete_award_category: { Args: { _key: string }; Returns: string }
      admin_remove_village_listing: { Args: { _id: string }; Returns: undefined }
      admin_save_award_category: { Args: { _key: string; _label: string; _note?: string; _sort?: number }; Returns: string }
      award_my_gap: { Args: Record<PropertyKey, never>; Returns: Json }
      award_overall_leader: { Args: Record<PropertyKey, never>; Returns: Json }
      award_voters: { Args: { _nominee: string }; Returns: { name: string; voted_at: string }[] }
      claim_invite: { Args: { _code: string }; Returns: Json }
      cancel_whatsapp_campaign: { Args: { _id: string }; Returns: boolean }
      lock_bulk_contacts: { Args: never; Returns: boolean }
      save_contacts: { Args: { _phones: string[]; _category: string; _source: string }; Returns: Json }
      admin_save_directory_contacts: { Args: { _rows: Json; _town: string; _district: string; _category: string; _profession: string }; Returns: Json }
      my_directory_listings: { Args: never; Returns: Json[] }
      update_my_directory_listing: {
        Args: { _id: string; _name: string; _town: string; _district: string; _category: string; _vehicle_type: string | null; _active: boolean }
        Returns: Json
      }
      admin_saved_contact_counts: { Args: never; Returns: { category: string; total: number }[] }
      admin_delete_bells: { Args: { _items: Json }; Returns: number }
      admin_delete_all_bells: { Args: never; Returns: number }
      ask_town_for_number: { Args: { _category: string; _town: string }; Returns: Json }
      number_request_for_helper: { Args: { _request: string }; Returns: Json }
      answer_number_request: { Args: { _request: string; _phone: string; _name?: string }; Returns: Json }
      set_no_number_requests: { Args: { _on: boolean }; Returns: boolean }
      competition_board: { Args: never; Returns: Json }
      cast_competition_vote: { Args: { _option: string; _device: string }; Returns: undefined }
      suggest_competition_option: { Args: { _box: string; _label: string }; Returns: undefined }
      record_my_bell: { Args: { _mobile?: string }; Returns: Json }
      admin_competition_boxes: { Args: never; Returns: Json }
      admin_save_competition_box: {
        Args: { _id: string | null; _title: string; _note: string; _sort: number; _active: boolean; _allow_suggestions: boolean }
        Returns: string
      }
      admin_delete_competition_box: { Args: { _id: string }; Returns: undefined }
      admin_save_competition_option: { Args: { _id: string | null; _box: string; _label: string; _sort: number }; Returns: string }
      admin_review_competition_option: { Args: { _id: string; _approve: boolean }; Returns: undefined }
      admin_delete_competition_option: { Args: { _id: string }; Returns: undefined }
      admin_set_competition_prize: { Args: { _kind: string; _id: string; _enabled: boolean; _text: string }; Returns: undefined }
      admin_reset_competition_votes: { Args: { _box: string }; Returns: number }
      directory_towns: { Args: Record<PropertyKey, never>; Returns: { town: string; district: string; listings: number }[] }
      set_my_public_place: { Args: { _place: string }; Returns: string | null }
      claim_my_referral: { Args: { _code: string }; Returns: string }
      referral_dhamaka_board: { Args: Record<PropertyKey, never>; Returns: Json }
      my_referral_standing: { Args: Record<PropertyKey, never>; Returns: Json }
      my_voter_lifetime: { Args: Record<PropertyKey, never>; Returns: Json }
      my_job_allowance: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_job_seeker_anniversaries: {
        Args: Record<PropertyKey, never>
        Returns: {
          user_id: string; full_name: string; phone: string; joined_at: string
          seeker_posts: number; charge: boolean | null; decided_at: string | null
        }[]
      }
      admin_set_job_seeker_billing: { Args: { _user: string; _charge: boolean }; Returns: undefined }
      admin_search_contacts: {
        Args: { _q: string; _limit?: number }
        Returns: {
          name: string; phone: string; category: string | null; town: string | null; detail: string | null
          email: string | null; source: string; user_id: string | null; total: number
        }[]
      }
      claim_whatsapp_campaign_batch: {
        Args: { _size: number }
        Returns: { campaign_id: string; message: string; phones: string[]; first_index: number; total: number }[]
      }
      finish_whatsapp_campaign_batch: {
        Args: { _id: string; _sent: number; _failed: number; _skipped: number }
        Returns: undefined
      }
      create_invite: { Args: { _phone: string; _profession: string }; Returns: string }
      dispatch_award_daily_leader: { Args: Record<PropertyKey, never>; Returns: number }
      dispatch_award_gap_notices: { Args: Record<PropertyKey, never>; Returns: number }
      invite_preview: { Args: { _code: string }; Returns: Json }
      raise_admin_alert: { Args: { _details?: string; _en: string; _key: string; _kind: string; _te: string }; Returns: string }
      report_client_alert: { Args: { _code: string; _kind: string }; Returns: undefined }
      request_otp_slot: { Args: { _phone: string; _purpose: string }; Returns: Json }
      resolve_admin_alert: { Args: { _id: string }; Returns: undefined }
      village_top: { Args: { _town: string }; Returns: Json }
      reveal_village_contacts: { Args: { _town: string; _kind: string; _category?: string | null; _section?: string | null; _next?: boolean }; Returns: Json }
      submit_viral_referrals: { Args: { _mobiles: string[] }; Returns: Json }
      my_viral_referral_status: { Args: Record<PropertyKey, never>; Returns: Json }
      viral_unlocked: { Args: { _user: string }; Returns: boolean }
      admin_directory_numbers: { Args: { _town: string; _category?: string | null }; Returns: { name: string; phone: string; category: string | null; source: string }[] }
      record_contact_share: { Args: { _town: string; _kind: string; _category?: string | null; _section?: string | null }; Returns: boolean }
      submit_village_contact: { Args: { _town: string; _kind: string; _category: string; _name: string; _phone: string; _ask?: string | null }; Returns: Json }
      my_community_ask_numbers: { Args: { _ask: string }; Returns: Json }
      save_my_vehicle_extras: { Args: { _vehicle_number: string; _regular_tons: number }; Returns: boolean }
      admin_member_profile: { Args: { _user: string }; Returns: Json }
      bell_notice_contact: { Args: { _notification: string }; Returns: Json }
      unlock_community_ask_numbers: { Args: { _ask: string }; Returns: boolean }
      set_community_notices_muted: { Args: { _muted: boolean }; Returns: boolean }
      my_community_notices_muted: { Args: never; Returns: boolean }
      my_existing_number_status: { Args: never; Returns: Json }
      award_board: { Args: { _category: string; _state?: string }; Returns: Json }
      award_leaders: { Args: Record<PropertyKey, never>; Returns: Json }
      award_profile: { Args: { _uid: string }; Returns: Json }
      cast_award_vote: { Args: { _device: string; _nominee: string }; Returns: undefined }
      enqueue_path_route_alerts: { Args: { _post: string }; Returns: number }
      leave_free_work: { Args: { _entry: string }; Returns: undefined }
      mobile_verified: { Args: { _uid: string }; Returns: boolean }
      my_free_work_entries: {
        Args: Record<PropertyKey, never>
        Returns: { area: string; category: string; created_at: string; id: string; section: string }[]
      }
      my_mobile_verified: { Args: Record<PropertyKey, never>; Returns: boolean }
      referral_code_available: { Args: { _code: string }; Returns: string }
      remove_my_award_entry: { Args: Record<PropertyKey, never>; Returns: undefined }
      route_alert_access: { Args: { _user: string }; Returns: boolean }
      save_my_award_entry: {
        Args: { _about?: string; _category: string; _profession?: string; _state: string; _town?: string }
        Returns: undefined
      }
      search_route_vehicles: {
        Args: { _date?: string; _from_lat: number; _from_lng: number; _to_lat: number; _to_lng: number }
        Returns: { along: number; post_id: string; start_gap_km: number; end_gap_km: number; radius_km: number }[]
      }
      route_match_radius_km: { Args: { slat: number; slng: number; tlat: number; tlng: number }; Returns: number }
      set_my_referral_code: { Args: { _code: string }; Returns: string }
      account_allowed: { Args: { _uid: string }; Returns: boolean }
      account_id_for_login_phone: { Args: { _phone: string }; Returns: string }
      activate_program_sharing: {
        Args: {
          _hashes: string[]
          _paths: string[]
          _post?: string
          _user: string
        }
        Returns: string
      }
      add_additional_phone_recipient: {
        Args: { _consent: boolean; _phone: string }
        Returns: string
      }
      add_bell_group_member: {
        Args: {
          _key: string
          _member: string
          _owner: string
          _section: string
        }
        Returns: string
      }
      add_discovery_category: {
        Args: { _creator: string; _name: string; _section: string }
        Returns: string
      }
      admin_activity_feed: {
        Args: Record<PropertyKey, never>
        Returns: {
          actor_id: string
          category: string
          created_at: string
          detail: string
          full_name: string
          hidden: boolean
          id: string
          is_read: boolean
          message: string
          phone: string
          photo: string
          post_exists: boolean
          post_id: string
          post_label: string
          section: string
        }[]
      }
      admin_activity_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_broadcast: { Args: { _message: string }; Returns: number }
      admin_evidence_sender: { Args: { _id: string }; Returns: string }
      admin_login_email_for_phone: { Args: { _phone: string }; Returns: string }
      admin_new_members: {
        Args: { _days?: number }
        Returns: {
          user_id: string | null
          full_name: string
          email: string | null
          phone: string
          town: string
          joined_at: string
          method: string
          bell: boolean
          stage: string
          last_update_day: string | null
          last_update_kind: string | null
          opted_out: boolean
          bell_at: string | null
          push: boolean
          mobile_verified: boolean
        }[]
      }
      admin_manage_account: {
        Args: { _action: string; _user: string }
        Returns: string
      }
      admin_membership_access: {
        Args: { _enable: boolean; _user: string }
        Returns: undefined
      }
      admin_referral_eligibility: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_remove_account_data: { Args: { _user: string }; Returns: undefined }
      admin_recent_bells: {
        Args: { _limit?: number }
        Returns: {
          actor_id: string
          detail: string
          full_name: string
          id: string
          kind: string
          phone: string
          photo: string
          post_id: string | null
          rang_at: string
          section: string
          trip_date: string | null
        }[]
      }
      admin_remove_bell_row: {
        Args: { _id: string; _section: string; _source: string }
        Returns: boolean
      }
      admin_rename_discovery_category: {
        Args: { _id: string; _name: string }
        Returns: boolean
      }
      admin_unblock_account: { Args: { _user: string }; Returns: boolean }
      admin_vehicle_records: { Args: { _offset?: number }; Returns: Json }
      admin_video_notice: {
        Args: { _message: string; _url: string }
        Returns: number
      }
      app_call_dial_number: { Args: { _other: string }; Returns: string }
      app_call_event_text: {
        Args: { _event: string; _video: boolean }
        Returns: string
      }
      apply_referral: { Args: { _code: string }; Returns: boolean }
      apply_service_priority: {
        Args: { _area: string; _category: string }
        Returns: undefined
      }
      auto_confirm_membership_evidence: {
        Args: { _id: string }
        Returns: undefined
      }
      begin_app_call: {
        Args: { _other: string; _video: boolean }
        Returns: string
      }
      bell_route_within_radius: {
        Args: { _actor: string; _demand: string; _post: string }
        Returns: boolean
      }
      block_confirmed_content: {
        Args: { _reason: string; _user: string }
        Returns: undefined
      }
      can_call_member: { Args: { _other: string }; Returns: boolean }
      can_notify: { Args: { _uid: string }; Returns: boolean }
      can_post_chat: {
        Args: { _other?: string; _post?: string }
        Returns: boolean
      }
      chat_bell_ready: {
        Args: { _other: string; _post?: string }
        Returns: boolean
      }
      chat_only_viewer: { Args: Record<PropertyKey, never>; Returns: boolean }
      chat_peer_identity: {
        Args: { _other: string }
        Returns: {
          full_name: string
          phone: string
          photo: string
        }[]
      }
      check_my_new_mobile: { Args: { _phone: string }; Returns: boolean }
      claim_push_deliveries: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempts: number
          available_at: string
          device_id: string
          id: string
          notification_id: string
          provider_status: number | null
          status: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "push_deliveries"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      cleanup_expired_bell_groups: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      complete_account_profile: {
        Args: {
          _categories?: string[]
          _category: string
          _kind: string
          _location: string
          _name: string
          _occupation: string
        }
        Returns: string
      }
      configure_referral_event: { Args: { _label: string }; Returns: undefined }
      confirm_edited_payment_image: {
        Args: { _message: string }
        Returns: undefined
      }
      confirm_referral_cash: {
        Args: { _amount_paise: number; _reference: string; _user: string }
        Returns: string
      }
      confirm_referral_join: {
        Args: { _code: string; _phone: string }
        Returns: boolean
      }
      consent_additional_phone_recipient: {
        Args: { _id: string }
        Returns: undefined
      }
      consume_directed_bell: {
        Args: { _target: string; _vehicle: boolean }
        Returns: undefined
      }
      consume_post_slot: {
        Args: { _id: string; _user: string }
        Returns: undefined
      }
      contact_field_allowed: {
        Args: { _field: string; _owner: string; _vehicle?: boolean }
        Returns: boolean
      }
      delete_post_everywhere: { Args: { _post: string }; Returns: boolean }
      dismiss_chat_items: {
        Args: {
          _all?: boolean
          _message?: string
          _other?: string
          _post?: string
        }
        Returns: number
      }
      dismiss_incoming_bell: {
        Args: { _id: string; _post?: string; _section: string; _source: string }
        Returns: boolean
      }
      dispatch_approximate_route_alerts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dispatch_daily_referral_board: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dispatch_free_work_notices: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dispatch_main_bell_runs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dispatch_program_requests: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dispatch_vehicle_availability: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dispatch_visible_post_matches: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ensure_my_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      expire_app_calls: { Args: Record<PropertyKey, never>; Returns: number }
      first_free_chat_available: { Args: { _other: string }; Returns: boolean }
      follow_vehicle_route: { Args: { _post: string }; Returns: string }
      free_work_category: { Args: { v: string }; Returns: string }
      free_work_chat: { Args: { _other: string }; Returns: boolean }
      free_work_notice_allowed: { Args: { _user: string }; Returns: boolean }
      free_work_opposite: { Args: { v: string }; Returns: string }
      get_post_details: { Args: { _post: string }; Returns: Json }
      grant_free_membership_month: {
        Args: { _source: string; _user: string }
        Returns: string
      }
      group_phone_text: { Args: { _body: string }; Returns: boolean }
      has_goods_membership: { Args: { _user?: string }; Returns: boolean }
      has_paid_bell: { Args: { _user: string }; Returns: boolean }
      has_paid_vehicle_chat: { Args: { _user: string }; Returns: boolean }
      has_prime99: { Args: { _user: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_work_membership: { Args: { _user: string }; Returns: boolean }
      hold_membership_evidence_for_admin: {
        Args: { _id: string }
        Returns: undefined
      }
      in_bell_group: { Args: { _group: string }; Returns: boolean }
      incoming_bell_reply_allowed: {
        Args: { _other: string; _post?: string }
        Returns: boolean
      }
      incoming_bell_times: {
        Args: { _post?: string; _section: string }
        Returns: {
          id: string
          rang_at: string
          source: string
        }[]
      }
      is_goods_post: {
        Args: {
          _post: Omit<
            Database["public"]["Tables"]["posts"]["Row"],
            Database["public"]["Tables"]["posts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      join_free_work: {
        Args: { _area: string; _category: string; _section: string }
        Returns: string
      }
      list_anonymous_bell_board: {
        Args: { _section: string }
        Returns: {
          area: string
          id: string
          need: string
          source: string
        }[]
      }
      list_area_bell_board: {
        Args: { _area: string; _section: string }
        Returns: {
          area: string
          id: string
          need: string
          source: string
        }[]
      }
      list_area_bell_board_near: {
        Args: { _area: string; _lat?: number; _lng?: number; _section: string }
        Returns: {
          area: string
          id: string
          need: string
          source: string
        }[]
      }
      update_own_post: {
        Args: { _changes: Json; _post: string }
        Returns: undefined
      }
      close_own_post: {
        Args: { _post: string }
        Returns: undefined
      }
      delete_own_post: {
        Args: { _post: string }
        Returns: string
      }
      list_chat_messages: {
        Args: { _other?: string; _post?: string }
        Returns: {
          app_call_id: string | null
          body: string
          call_event: string | null
          chat_phone: string
          created_at: string
          id: string
          image_path: string
          is_auto: boolean
          needs_admin: boolean
          post_id: string | null
          receiver_id: string
          sender_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_free_work: {
        Args: { _area?: string; _category?: string; _section: string }
        Returns: {
          area: string
          category: string
          id: string
          source: string
        }[]
      }
      list_free_work_interest_contacts: {
        Args: { _area?: string; _category?: string; _section: string }
        Returns: {
          area: string
          category: string
          full_name: string
          id: string
          other_id: string
          own: boolean
          phone: string
          photo: string
          rang_at: string
          shown: boolean
          source: string
        }[]
      }
      list_free_work_interests: {
        Args: { _area?: string; _category?: string; _section: string }
        Returns: {
          area: string
          category: string
          id: string
          source: string
        }[]
      }
      list_post_bell_contacts: {
        Args: { _post: string }
        Returns: {
          area: string
          can_delete: boolean
          full_name: string
          id: string
          need: string
          other_id: string
          phone: string
          photo: string
          post_id: string
          source: string
        }[]
      }
      requested_service_numbers: {
        Args: { _area: string; _category?: string }
        Returns: Json
      }
      admin_save_asked_number: {
        Args: { _name: string; _phone: string; _town: string; _category: string }
        Returns: Json
      }
      list_service_priority: {
        Args: { _area: string; _category?: string }
        Returns: {
          area: string
          category: string
          id: string
          name: string | null
          phone: string | null
          shown: boolean
          priority: number
          source: string
        }[]
      }
      list_vehicle_bell_contacts: {
        Args: { _area?: string; _section: string }
        Returns: {
          area: string
          full_name: string
          id: string
          need: string
          own: boolean
          phone: string
          photo: string
          trip_date: string | null
          rang_at: string
          shown: boolean
        }[]
      }
      list_vehicle_bell_contacts_near: {
        Args: { _area?: string; _lat?: number; _lng?: number; _section: string }
        Returns: {
          area: string
          full_name: string
          id: string
          need: string
          own: boolean
          phone: string
          photo: string
          trip_date: string | null
          rang_at: string
          shown: boolean
        }[]
      }
      list_vehicle_bell_demands: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          display_name: string
          from_place: string
          id: string
          post_id: string | null
          rang_at: string
          to_place: string
          user_id: string
          vehicle_type: string
        }[]
        SetofOptions: {
          from: "*"
          to: "vehicle_bell_demands"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mark_free_work_category_bell: {
        Args: { _entry: string }
        Returns: undefined
      }
      mark_my_vehicle_booked: { Args: { _post: string }; Returns: undefined }
      my_additional_phone_recipients: {
        Args: Record<PropertyKey, never>
        Returns: {
          approved_at: string
          created_at: string
          id: string
          payment_status: string
          phone: string
          recipient_consent_at: string
          verified_at: string
        }[]
      }
      my_additional_recipient_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          owner_id: string
          phone: string
        }[]
      }
      my_bell_groups: {
        Args: Record<PropertyKey, never>
        Returns: {
          expires_at: string
          id: string
          is_owner: boolean
          members: number
          section: string
        }[]
      }
      my_free_work_bell_notices: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          category: string
          notification_id: string
          ringer: string
          section: string
        }[]
      }
      my_goods_membership: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_incoming_bell_contacts: {
        Args: { _post?: string; _section: string }
        Returns: {
          area: string
          full_name: string
          id: string
          need: string
          other_id: string
          phone: string
          photo: string
          post_id: string
          source: string
        }[]
      }
      my_incoming_bells: {
        Args: { _post?: string; _section: string }
        Returns: {
          area: string
          id: string
          need: string
          post_id: string
          source: string
        }[]
      }
      my_manageable_additions: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          section: string
          source: string
        }[]
      }
      my_membership_price: { Args: Record<PropertyKey, never>; Returns: number }
      my_plan_tier: { Args: Record<PropertyKey, never>; Returns: string }
      my_bells_left_today: { Args: Record<PropertyKey, never>; Returns: number }
      area_free_slots_left: { Args: { _town: string }; Returns: number }
      admin_grant_plan: { Args: { _amount: number; _enable: boolean; _months?: number; _user: string }; Returns: undefined }
      my_notification_quota: { Args: Record<PropertyKey, never>; Returns: Json }
      my_payment_verification_pending: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_phone_change_available: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_post_quota99: { Args: Record<PropertyKey, never>; Returns: Json }
      my_prime99: { Args: Record<PropertyKey, never>; Returns: Json }
      my_profile_access_ready: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_program_referrals: { Args: Record<PropertyKey, never>; Returns: Json }
      my_referral_payment_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          joined_at: string
          joined_user: string
        }[]
      }
      my_referral_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      my_referral_vip: { Args: Record<PropertyKey, never>; Returns: Json }
      next_notice_open: {
        Args: { _at?: string; _zone?: string }
        Returns: string
      }
      notice_window_open: {
        Args: { _at?: string; _zone?: string }
        Returns: boolean
      }
      notification_delivery_allowed: {
        Args: { _notice: string; _user: string }
        Returns: boolean
      }
      notify_matches: { Args: { _post_id: string }; Returns: number }
      notify_nearby_vehicles: { Args: { _post: string }; Returns: number }
      open_anonymous_bell_chat: {
        Args: { _id: string; _source: string }
        Returns: string
      }
      open_free_work_chat: {
        Args: { _id: string; _section: string; _source: string }
        Returns: string
      }
      open_incoming_bell_chat: {
        Args: { _id: string; _section: string; _source: string }
        Returns: {
          other_id: string
          post_id: string
        }[]
      }
      open_service_chat: { Args: { _other: string }; Returns: boolean }
      open_vehicle_chat: { Args: { _post: string }; Returns: string }
      open_vehicle_demand_chat: { Args: { _demand: string }; Returns: string }
      package_previous_can_post_chat: {
        Args: { _other?: string; _post?: string }
        Returns: boolean
      }
      paid_alert_ready: { Args: { _user: string }; Returns: boolean }
      post_alert_eligible: { Args: { _user: string }; Returns: boolean }
      post_edit_fields: {
        Args: { _post: string }
        Returns: {
          contact_phone: string
          description: string
          driver_name: string
        }[]
      }
      post_listing_visible: {
        Args: {
          _at?: string
          p: Omit<
            Database["public"]["Tables"]["posts"]["Row"],
            Database["public"]["Tables"]["posts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      post_text_prohibited: { Args: { _text: string }; Returns: boolean }
      posts_match_area: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["posts"]["Row"],
            Database["public"]["Tables"]["posts"]["ComputedFields"]
          >
          b: Omit<
            Database["public"]["Tables"]["posts"]["Row"],
            Database["public"]["Tables"]["posts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      process_program_referral: { Args: { _user: string }; Returns: number }
      profile_ready_for_actions: { Args: { _user: string }; Returns: boolean }
      public_bell_photo_allowed: { Args: { _path: string }; Returns: boolean }
      public_competition_areas: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_referral_vip_board: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_service_directory: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_service_requests: {
        Args: { _area: string }
        Returns: {
          area: string
          id: string
          service: string
        }[]
      }
      public_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      record_evidence_hashes: {
        Args: { _claim: string; _hashes: string[] }
        Returns: undefined
      }
      record_referral_prize_paid: {
        Args: { _receipt: string; _reference: string }
        Returns: undefined
      }
      record_service_view: {
        Args: { _id: string; _visitor: string }
        Returns: undefined
      }
      redeem_reward_points: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      reel_battle_results: {
        Args: { _battle: string }
        Returns: {
          reel_id: string
          votes: number
        }[]
      }
      referral_payment_stats: {
        Args: { _from?: string; _to?: string }
        Returns: {
          eligible: boolean
          joins: number
          paid: number
          percent: number
          user_id: string
        }[]
      }
      referral_target: { Args: { _d: string }; Returns: number }
      referral_vip_ranks: {
        Args: Record<PropertyKey, never>
        Returns: {
          joins: number
          rank_no: number
          user_id: string
        }[]
      }
      referral_vip_slots: { Args: Record<PropertyKey, never>; Returns: Json }
      refresh_referral_vip_notices: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      register_membership_evidence: {
        Args: {
          _amount: number
          _message: string
          _payer: string
          _reference: string
          _user: string
        }
        Returns: string
      }
      remove_my_addition: {
        Args: { _id: string; _section: string; _source: string }
        Returns: boolean
      }
      request_bell_group_booking: { Args: { _group: string }; Returns: string }
      request_own_bell_notice: { Args: { _device: string }; Returns: string }
      request_password_reset: { Args: { _phone: string }; Returns: undefined }
      request_phone_entry: {
        Args: { _hash: string; _phone: string }
        Returns: string
      }
      request_service: {
        Args: { _area: string; _service: string }
        Returns: string
      }
      request_vehicle_availability: { Args: { _post: string }; Returns: string }
      respond_service_request: { Args: { _request: string }; Returns: string }
      review_additional_recipient_payment: {
        Args: { _approve: boolean; _id: string }
        Returns: undefined
      }
      review_bell_group_booking: {
        Args: { _accept: boolean; _booking: string }
        Returns: undefined
      }
      review_membership: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: undefined
      }
      review_membership_evidence: {
        Args: { _approve: boolean; _id: string }
        Returns: undefined
      }
      review_phone_entry: {
        Args: { _account?: string; _approve: boolean; _id: string }
        Returns: undefined
      }
      review_post_evidence: {
        Args: { _approve: boolean; _id: string }
        Returns: undefined
      }
      review_post_evidence_with_reason: {
        Args: { _approve: boolean; _id: string; _note: string }
        Returns: undefined
      }
      review_prime99: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: undefined
      }
      review_provider_contacts: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: undefined
      }
      review_sharing_claim: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: undefined
      }
      ring_chat: { Args: { _other: string; _post?: string }; Returns: boolean }
      ring_free_work: {
        Args: { _id: string; _section: string; _source: string }
        Returns: string
      }
      ring_my_main_bell: { Args: Record<PropertyKey, never>; Returns: number }
      ring_post: { Args: { _post_id: string }; Returns: string }
      ring_service: { Args: { _owner: string }; Returns: string }
      ring_vehicle_board: { Args: { _demand: string }; Returns: string }
      ring_vehicle_demand_on_date: {
        Args: { _category?: string; _date: string; _from?: string; _name_consent?: boolean; _post?: string; _to?: string; _vehicle?: string }
        Returns: string
      }
      ring_vehicle_demand: {
        Args: {
          _category?: string
          _from?: string
          _name_consent?: boolean
          _post?: string
          _to?: string
          _vehicle?: string
        }
        Returns: string
      }
      route_endpoints_match: {
        Args: {
          _a: number
          _b: number
          _c: number
          _d: number
          _e: number
          _f: number
          _g: number
          _h: number
        }
        Returns: boolean
      }
      run_main_bell_batch: { Args: { _user: string }; Returns: number }
      save_detailed_vehicle_route: {
        Args: { _from: string; _to: string; _tons: number; _vehicle: string }
        Returns: string
      }
      save_service_listing: {
        Args: {
          _category: string
          _name: string
          _published: boolean
          _service: string
          _town: string
        }
        Returns: undefined
      }
      create_service_listing: {
        Args: {
          _bio: string
          _category: string
          _name: string
          _photo: string
          _published: boolean
          _service: string
          _town: string
        }
        Returns: undefined
      }
      save_service_profile: {
        Args: {
          _bio: string
          _name: string
          _photo: string
          _published: boolean
          _service: string
        }
        Returns: undefined
      }
      save_typed_vehicle_route_points: {
        Args: {
          _from: string
          _from_lat: number
          _from_lng: number
          _to: string
          _to_lat: number
          _to_lng: number
          _tons: number
          _vehicle: string
        }
        Returns: string
      }
      save_vehicle_post_points: {
        Args: {
          _from_lat: number
          _from_lng: number
          _post: string
          _to_lat: number
          _to_lng: number
        }
        Returns: undefined
      }
      save_vehicle_route: {
        Args: { _from: string; _to: string }
        Returns: string
      }
      save_vehicle_route_points: {
        Args: {
          _from: string
          _from_lat: number
          _from_lng: number
          _to: string
          _to_lat: number
          _to_lng: number
        }
        Returns: string
      }
      select_weekly_winners: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      send_app_call_signal: {
        Args: { _call: string; _kind: string; _payload?: Json }
        Returns: undefined
      }
      send_bell_group_message: {
        Args: { _body: string; _group: string }
        Returns: string
      }
      send_referral_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      service_occupation: { Args: { _value: string }; Returns: string }
      service_priority_position: {
        Args: { _area: string; _user: string }
        Returns: number
      }
      service_profile_data: { Args: { _id: string }; Returns: Json }
      set_program_reminders: { Args: { _enabled: boolean }; Returns: undefined }
      set_vehicle_available: { Args: { _post: string }; Returns: undefined }
      social_like_count: {
        Args: { _post?: string; _reel?: string }
        Returns: number
      }
      social_target_visible: {
        Args: { _post: string; _reel: string }
        Returns: boolean
      }
      straight_line_km: {
        Args: { a_lat: number; a_lng: number; b_lat: number; b_lng: number }
        Returns: number
      }
      submit_additional_recipient_screenshot: {
        Args: { _path: string; _recipient: string; _reference: string }
        Returns: string
      }
      submit_membership_screenshot: {
        Args: {
          _amount: number
          _beneficiary: string
          _path: string
          _reference: string
        }
        Returns: string
      }
      submit_post_evidence: {
        Args: { _paths: string[]; _post: string; _purpose: string }
        Returns: string
      }
      submit_provider_contacts: { Args: { _rows: Json }; Returns: string }
      submit_verified_post_evidence: {
        Args: {
          _hashes: string[]
          _paths: string[]
          _post: string
          _purpose: string
          _user: string
        }
        Returns: string
      }
      subscription_post_limit: { Args: { _user: string }; Returns: number }
      subscription_posts_used: {
        Args: { _start: string; _user: string }
        Returns: number
      }
      support_admin_id: { Args: Record<PropertyKey, never>; Returns: string }
      vehicle_alert_context: {
        Args: { _target: string; _user: string }
        Returns: string
      }
      vehicle_bell_route: {
        Args: { _from: string; _to: string }
        Returns: string
      }
      vehicle_contact_access: { Args: { _user: string }; Returns: boolean }
      vehicle_post_photo_allowed: { Args: { _path: string }; Returns: boolean }
      vehicle_public_details: { Args: { _post: string }; Returns: Json }
      vip_daily_reconcile: { Args: Record<PropertyKey, never>; Returns: number }
      weekly_winner_photo_ok: { Args: { _path: string }; Returns: boolean }
      weekly_winner_public_ok: {
        Args: { _created: string; _path: string; _user: string }
        Returns: boolean
      }
      work_access_internal: { Args: { _user: string }; Returns: boolean }
      work_occupation: { Args: { _value: string }; Returns: string }
      work_posts_match: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["posts"]["Row"],
            Database["public"]["Tables"]["posts"]["ComputedFields"]
          >
          b: Omit<
            Database["public"]["Tables"]["posts"]["Row"],
            Database["public"]["Tables"]["posts"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
