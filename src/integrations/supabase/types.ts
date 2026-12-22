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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          restaurant_id: string | null
          target_id: string | null
          target_label: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          restaurant_id?: string | null
          target_id?: string | null
          target_label?: string
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          restaurant_id?: string | null
          target_id?: string | null
          target_label?: string
          target_type?: string
        }
        Relationships: []
      }
      admin_billing_notifications: {
        Row: {
          body: string
          created_at: string
          environment: string
          event_key: string
          id: string
          is_read: boolean
          metadata: NonNullable<Json>
          read_by: string | null
          restaurant_id: string | null
          stripe_event_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          environment: string
          event_key: string
          id?: string
          is_read?: boolean
          metadata?: NonNullable<Json>
          read_by?: string | null
          restaurant_id?: string | null
          stripe_event_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          environment?: string
          event_key?: string
          id?: string
          is_read?: boolean
          metadata?: NonNullable<Json>
          read_by?: string | null
          restaurant_id?: string | null
          stripe_event_id?: string
          title?: string
        }
        Relationships: []
      }
      admin_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          target_id: string
          target_type: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      billing_email_deliveries: {
        Row: {
          audience: string
          created_at: string
          detail: string
          environment: string
          event_key: string
          id: string
          provider_message_id: string | null
          recipient_email: string
          restaurant_id: string | null
          sent_at: string | null
          status: string
          stripe_event_id: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          created_at?: string
          detail?: string
          environment: string
          event_key: string
          id?: string
          provider_message_id?: string | null
          recipient_email: string
          restaurant_id?: string | null
          sent_at?: string | null
          status?: string
          stripe_event_id: string
        }
        Update: {
          audience?: string
          created_at?: string
          detail?: string
          environment?: string
          event_key?: string
          id?: string
          provider_message_id?: string | null
          recipient_email?: string
          restaurant_id?: string | null
          sent_at?: string | null
          status?: string
          stripe_event_id?: string
        }
        Relationships: []
      }
      call_recordings: {
        Row: {
          attempts: number
          call_id: string
          created_at: string
          duration_seconds: number | null
          expires_at: string
          external_url: string | null
          id: string
          provider_recording_id: string
          restaurant_id: string
          status: string
          storage_path: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          call_id: string
          created_at?: string
          duration_seconds?: number | null
          expires_at: string
          external_url?: string | null
          id?: string
          provider_recording_id: string
          restaurant_id: string
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          call_id?: string
          created_at?: string
          duration_seconds?: number | null
          expires_at?: string
          external_url?: string | null
          id?: string
          provider_recording_id?: string
          restaurant_id?: string
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_recordings_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_recordings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      callback_requests: {
        Row: {
          auto_resolved: boolean
          call_id: string | null
          created_at: string
          customer_name: string
          customer_phone: string
          enquiry_type: string
          id: string
          reason: string
          resolution_note: string
          resolved_at: string | null
          resolved_by: string | null
          restaurant_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_resolved?: boolean
          call_id?: string | null
          created_at?: string
          customer_name?: string
          customer_phone: string
          enquiry_type?: string
          id?: string
          reason: string
          resolution_note?: string
          resolved_at?: string | null
          resolved_by?: string | null
          restaurant_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          auto_resolved?: boolean
          call_id?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string
          enquiry_type?: string
          id?: string
          reason?: string
          resolution_note?: string
          resolved_at?: string | null
          resolved_by?: string | null
          restaurant_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "callback_requests_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callback_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          access_source: string
          created_at: string
          customer_phone: string | null
          direction: string
          ended_at: string | null
          error_message: string | null
          id: string
          outcome: string
          provider_call_id: string | null
          purpose: string | null
          restaurant_id: string
          run_id: string | null
          session_id: string | null
          started_at: string
          summary: string
          transcript: string
          usage_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          access_source?: string
          created_at?: string
          customer_phone?: string | null
          direction?: string
          ended_at?: string | null
          error_message?: string | null
          id?: string
          outcome?: string
          provider_call_id?: string | null
          purpose?: string | null
          restaurant_id: string
          run_id?: string | null
          session_id?: string | null
          started_at?: string
          summary?: string
          transcript?: string
          usage_seconds?: number | null
        }
        Update: {
          access_source?: string
          created_at?: string
          customer_phone?: string | null
          direction?: string
          ended_at?: string | null
          error_message?: string | null
          id?: string
          outcome?: string
          provider_call_id?: string | null
          purpose?: string | null
          restaurant_id?: string
          run_id?: string | null
          session_id?: string | null
          started_at?: string
          summary?: string
          transcript?: string
          usage_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "calls_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_inquiries: {
        Row: {
          attachment_name: string
          country: string
          created_at: string
          email: string
          enquiry_type: string
          id: string
          interested_services: string[]
          message: string
          name: string
          phone: string
          reference_id: string
          restaurant_name: string
          routing_destination: string
          topic: string
          webhook_delivered: boolean
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string
          country?: string
          created_at?: string
          email: string
          enquiry_type: string
          id?: string
          interested_services?: string[]
          message: string
          name: string
          phone?: string
          reference_id: string
          restaurant_name?: string
          routing_destination: string
          topic: string
          webhook_delivered?: boolean
        }
        Update: {
          attachment_name?: string
          country?: string
          created_at?: string
          email?: string
          enquiry_type?: string
          id?: string
          interested_services?: string[]
          message?: string
          name?: string
          phone?: string
          reference_id?: string
          restaurant_name?: string
          routing_destination?: string
          topic?: string
          webhook_delivered?: boolean
        }
        Relationships: []
      }
      delivery_areas: {
        Row: {
          created_at: string
          id: string
          postcode: string
          restaurant_id: string
          suburb: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          postcode: string
          restaurant_id: string
          suburb?: string
        }
        Update: {
          created_at?: string
          id?: string
          postcode?: string
          restaurant_id?: string
          suburb?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_areas_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_hooks: {
        Row: {
          name: string
          token: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          name: string
          token?: string
          updated_at?: string
          url: string
        }
        Update: {
          name?: string
          token?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      menu_items: {
        Row: {
          allergen_notes: string
          available: boolean
          created_at: string
          description: string
          dietary_labels: string[]
          id: string
          name: string
          position: number
          price_cents: number
          restaurant_id: string
          section_id: string
          sold_out: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergen_notes?: string
          available?: boolean
          created_at?: string
          description?: string
          dietary_labels?: string[]
          id?: string
          name: string
          position?: number
          price_cents: number
          restaurant_id: string
          section_id: string
          sold_out?: boolean
          updated_at?: string
        }
        Update: {
          allergen_notes?: string
          available?: boolean
          created_at?: string
          description?: string
          dietary_labels?: string[]
          id?: string
          name?: string
          position?: number
          price_cents?: number
          restaurant_id?: string
          section_id?: string
          sold_out?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "menu_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_option_groups: {
        Row: {
          created_at: string
          id: string
          maximum_choices: number
          menu_item_id: string
          minimum_choices: number
          name: string
          position: number
          required: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          maximum_choices?: number
          menu_item_id: string
          minimum_choices?: number
          name: string
          position?: number
          required?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          maximum_choices?: number
          menu_item_id?: string
          minimum_choices?: number
          name?: string
          position?: number
          required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "menu_option_groups_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_options: {
        Row: {
          available: boolean
          created_at: string
          id: string
          name: string
          option_group_id: string
          position: number
          price_delta_cents: number
        }
        ComputedFields: never
        Insert: {
          available?: boolean
          created_at?: string
          id?: string
          name: string
          option_group_id: string
          position?: number
          price_delta_cents?: number
        }
        Update: {
          available?: boolean
          created_at?: string
          id?: string
          name?: string
          option_group_id?: string
          position?: number
          price_delta_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_options_option_group_id_fkey"
            columns: ["option_group_id"]
            isOneToOne: false
            referencedRelation: "menu_option_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_sections: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          restaurant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_sections_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          email: boolean
          event_key: string
          in_app: boolean
          restaurant_id: string
          sound: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email?: boolean
          event_key: string
          in_app?: boolean
          restaurant_id: string
          sound?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          email?: boolean
          event_key?: string
          in_app?: boolean
          restaurant_id?: string
          sound?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          event_key: string
          id: string
          link: string
          read_at: string | null
          restaurant_id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          event_key: string
          id?: string
          link?: string
          read_at?: string | null
          restaurant_id: string
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          event_key?: string
          id?: string
          link?: string
          read_at?: string | null
          restaurant_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      opening_hours: {
        Row: {
          close_time: string | null
          created_at: string
          day_of_week: number
          id: string
          is_closed: boolean
          open_time: string | null
          restaurant_id: string
          second_close_time: string | null
          second_open_time: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          close_time?: string | null
          created_at?: string
          day_of_week: number
          id?: string
          is_closed?: boolean
          open_time?: string | null
          restaurant_id: string
          second_close_time?: string | null
          second_open_time?: string | null
          updated_at?: string
        }
        Update: {
          close_time?: string | null
          created_at?: string
          day_of_week?: number
          id?: string
          is_closed?: boolean
          open_time?: string | null
          restaurant_id?: string
          second_close_time?: string | null
          second_open_time?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opening_hours_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          note: string
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string
          order_id?: string
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          line_total_cents: number
          menu_item_id: string | null
          name: string
          notes: string
          options: NonNullable<Json>
          order_id: string
          quantity: number
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          line_total_cents: number
          menu_item_id?: string | null
          name: string
          notes?: string
          options?: NonNullable<Json>
          order_id: string
          quantity: number
          unit_price_cents: number
        }
        Update: {
          created_at?: string
          id?: string
          line_total_cents?: number
          menu_item_id?: string | null
          name?: string
          notes?: string
          options?: NonNullable<Json>
          order_id?: string
          quantity?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          amount_cents: number
          created_at: string
          environment: string
          expires_at: string
          fee_cents: number
          id: string
          order_id: string
          paid_at: string | null
          payment_url: string | null
          restaurant_id: string
          status: string
          stripe_account_id: string | null
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          environment: string
          expires_at: string
          fee_cents?: number
          id?: string
          order_id: string
          paid_at?: string | null
          payment_url?: string | null
          restaurant_id: string
          status?: string
          stripe_account_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          environment?: string
          expires_at?: string
          fee_cents?: number
          id?: string
          order_id?: string
          paid_at?: string | null
          payment_url?: string | null
          restaurant_id?: string
          status?: string
          stripe_account_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payments_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          call_id: string | null
          created_at: string
          customer_name: string
          customer_phone: string
          delivery_address: string | null
          delivery_fee_cents: number
          delivery_postcode: string | null
          delivery_suburb: string | null
          id: string
          notes: string
          order_number: string
          order_type: Database["public"]["Enums"]["order_type"]
          paid_at: string | null
          payment_link_expires_at: string | null
          payment_status: string
          requested_at: string | null
          restaurant_id: string
          source: string
          status: Database["public"]["Enums"]["order_status"]
          subtotal_cents: number
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          call_id?: string | null
          created_at?: string
          customer_name: string
          customer_phone: string
          delivery_address?: string | null
          delivery_fee_cents?: number
          delivery_postcode?: string | null
          delivery_suburb?: string | null
          id?: string
          notes?: string
          order_number?: string
          order_type: Database["public"]["Enums"]["order_type"]
          paid_at?: string | null
          payment_link_expires_at?: string | null
          payment_status?: string
          requested_at?: string | null
          restaurant_id: string
          source?: string
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_cents: number
          total_cents: number
          updated_at?: string
        }
        Update: {
          call_id?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string
          delivery_address?: string | null
          delivery_fee_cents?: number
          delivery_postcode?: string | null
          delivery_suburb?: string | null
          id?: string
          notes?: string
          order_number?: string
          order_type?: Database["public"]["Enums"]["order_type"]
          paid_at?: string | null
          payment_link_expires_at?: string | null
          payment_status?: string
          requested_at?: string | null
          restaurant_id?: string
          source?: string
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_cents?: number
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_password_requirements: {
        Row: {
          cleared_at: string | null
          created_at: string
          created_by: string | null
          must_change_password: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          created_at?: string
          created_by?: string | null
          must_change_password?: boolean
          user_id: string
        }
        Update: {
          cleared_at?: string | null
          created_at?: string
          created_by?: string | null
          must_change_password?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_password_requirements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_password_requirements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_number_pool: {
        Row: {
          added_by: string
          assigned_at: string | null
          created_at: string
          id: string
          phone_number: string
          provider_sid: string
          restaurant_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_by: string
          assigned_at?: string | null
          created_at?: string
          id?: string
          phone_number: string
          provider_sid: string
          restaurant_id?: string | null
        }
        Update: {
          added_by?: string
          assigned_at?: string | null
          created_at?: string
          id?: string
          phone_number?: string
          provider_sid?: string
          restaurant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_number_pool_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_number_requests: {
        Row: {
          created_at: string
          error_message: string | null
          provider_sid: string | null
          requested_by: string
          requested_number: string
          restaurant_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          provider_sid?: string | null
          requested_by: string
          requested_number: string
          restaurant_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          provider_sid?: string | null
          requested_by?: string
          requested_number?: string
          restaurant_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_number_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_provider_records: {
        Row: {
          address_sid: string
          bundle_sid: string
          created_at: string
          restaurant_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_sid?: string
          bundle_sid?: string
          created_at?: string
          restaurant_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
        }
        Update: {
          address_sid?: string
          bundle_sid?: string
          created_at?: string
          restaurant_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_provider_records_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_setups: {
        Row: {
          ai_number_tested_at: string | null
          business_address: string
          business_number: string
          carrier: string
          check_message: string
          check_status: string
          costs_accepted_at: string | null
          created_at: string
          existing_number: string
          forwarding_confirmed_at: string | null
          forwarding_mode: string
          legal_name: string
          number_choice: string | null
          representative_email: string
          representative_name: string
          restaurant_id: string
          service_type: string
          submitted_at: string | null
          updated_at: string
          website: string
        }
        ComputedFields: never
        Insert: {
          ai_number_tested_at?: string | null
          business_address?: string
          business_number?: string
          carrier?: string
          check_message?: string
          check_status?: string
          costs_accepted_at?: string | null
          created_at?: string
          existing_number?: string
          forwarding_confirmed_at?: string | null
          forwarding_mode?: string
          legal_name?: string
          number_choice?: string | null
          representative_email?: string
          representative_name?: string
          restaurant_id: string
          service_type?: string
          submitted_at?: string | null
          updated_at?: string
          website?: string
        }
        Update: {
          ai_number_tested_at?: string | null
          business_address?: string
          business_number?: string
          carrier?: string
          check_message?: string
          check_status?: string
          costs_accepted_at?: string | null
          created_at?: string
          existing_number?: string
          forwarding_confirmed_at?: string | null
          forwarding_mode?: string
          legal_name?: string
          number_choice?: string | null
          representative_email?: string
          representative_name?: string
          restaurant_id?: string
          service_type?: string
          submitted_at?: string | null
          updated_at?: string
          website?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_setups_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          level: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          level?: string
          user_id: string
        }
        Update: {
          created_at?: string
          level?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          banner_enabled: boolean
          banner_message: string
          billing_notification_email: string | null
          billing_notification_events: NonNullable<Json>
          connection_checks: NonNullable<Json>
          default_greeting: string | null
          default_pickup_preparation_minutes: number | null
          default_reservation_capacity: number | null
          default_reservation_max_party_size: number | null
          default_reservation_slot_minutes: number | null
          email_from: string
          id: boolean
          payments_live_webhook_secret: string
          payments_sandbox_webhook_secret: string
          shared_ai_instructions: string
          smtp_host: string
          smtp_pass: string
          smtp_port: number
          smtp_user: string
          stripe_live_api_key: string
          stripe_sandbox_api_key: string
          subscription_enforcement_enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          banner_enabled?: boolean
          banner_message?: string
          billing_notification_email?: string | null
          billing_notification_events?: NonNullable<Json>
          connection_checks?: NonNullable<Json>
          default_greeting?: string | null
          default_pickup_preparation_minutes?: number | null
          default_reservation_capacity?: number | null
          default_reservation_max_party_size?: number | null
          default_reservation_slot_minutes?: number | null
          email_from?: string
          id?: boolean
          payments_live_webhook_secret?: string
          payments_sandbox_webhook_secret?: string
          shared_ai_instructions?: string
          smtp_host?: string
          smtp_pass?: string
          smtp_port?: number
          smtp_user?: string
          stripe_live_api_key?: string
          stripe_sandbox_api_key?: string
          subscription_enforcement_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          banner_enabled?: boolean
          banner_message?: string
          billing_notification_email?: string | null
          billing_notification_events?: NonNullable<Json>
          connection_checks?: NonNullable<Json>
          default_greeting?: string | null
          default_pickup_preparation_minutes?: number | null
          default_reservation_capacity?: number | null
          default_reservation_max_party_size?: number | null
          default_reservation_slot_minutes?: number | null
          email_from?: string
          id?: boolean
          payments_live_webhook_secret?: string
          payments_sandbox_webhook_secret?: string
          shared_ai_instructions?: string
          smtp_host?: string
          smtp_pass?: string
          smtp_port?: number
          smtp_user?: string
          stripe_live_api_key?: string
          stripe_sandbox_api_key?: string
          subscription_enforcement_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      regional_plan_prices: {
        Row: {
          complete_cents: number
          currency: string
          growth_cents: number
          region_code: string
          starter_cents: number
          tax_label: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          complete_cents: number
          currency: string
          growth_cents: number
          region_code: string
          starter_cents: number
          tax_label: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          complete_cents?: number
          currency?: string
          growth_cents?: number
          region_code?: string
          starter_cents?: number
          tax_label?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      reservation_special_dates: {
        Row: {
          close_time: string | null
          created_at: string
          date: string
          id: string
          is_closed: boolean
          label: string
          open_time: string | null
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          close_time?: string | null
          created_at?: string
          date: string
          id?: string
          is_closed?: boolean
          label?: string
          open_time?: string | null
          restaurant_id: string
        }
        Update: {
          close_time?: string | null
          created_at?: string
          date?: string
          id?: string
          is_closed?: boolean
          label?: string
          open_time?: string | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservation_special_dates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          call_id: string | null
          created_at: string
          custom_answer: string
          customer_email: string
          customer_name: string
          customer_phone: string
          id: string
          management_token_expires_at: string | null
          management_token_hash: string | null
          notes: string
          party_size: number
          reservation_number: string
          reservation_start: string
          restaurant_id: string
          seating_area_id: string | null
          source: string
          status: Database["public"]["Enums"]["reservation_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          call_id?: string | null
          created_at?: string
          custom_answer?: string
          customer_email?: string
          customer_name: string
          customer_phone: string
          id?: string
          management_token_expires_at?: string | null
          management_token_hash?: string | null
          notes?: string
          party_size: number
          reservation_number?: string
          reservation_start: string
          restaurant_id: string
          seating_area_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["reservation_status"]
          updated_at?: string
        }
        Update: {
          call_id?: string | null
          created_at?: string
          custom_answer?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          id?: string
          management_token_expires_at?: string | null
          management_token_hash?: string | null
          notes?: string
          party_size?: number
          reservation_number?: string
          reservation_start?: string
          restaurant_id?: string
          seating_area_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["reservation_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_seating_area_id_fkey"
            columns: ["seating_area_id"]
            isOneToOne: false
            referencedRelation: "seating_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_ghl_integrations: {
        Row: {
          api_key_hash: string | null
          api_key_prefix: string
          created_at: string
          enabled: boolean
          last_inbound_at: string | null
          last_outbound_at: string | null
          last_outbound_error: string | null
          last_sync_at: string | null
          last_sync_error: string | null
          location_id: string
          outbound_webhook_secret: string
          outbound_webhook_url: string
          private_integration_token: string | null
          private_token_prefix: string | null
          restaurant_id: string
          send_twilio_sms: boolean
          updated_at: string
          web_channel_mode: string
          web_widget_id: string
          web_widget_script_url: string
        }
        ComputedFields: never
        Insert: {
          api_key_hash?: string | null
          api_key_prefix?: string
          created_at?: string
          enabled?: boolean
          last_inbound_at?: string | null
          last_outbound_at?: string | null
          last_outbound_error?: string | null
          last_sync_at?: string | null
          last_sync_error?: string | null
          location_id?: string
          outbound_webhook_secret?: string
          outbound_webhook_url?: string
          private_integration_token?: string | null
          private_token_prefix?: string | null
          restaurant_id: string
          send_twilio_sms?: boolean
          updated_at?: string
          web_channel_mode?: string
          web_widget_id?: string
          web_widget_script_url?: string
        }
        Update: {
          api_key_hash?: string | null
          api_key_prefix?: string
          created_at?: string
          enabled?: boolean
          last_inbound_at?: string | null
          last_outbound_at?: string | null
          last_outbound_error?: string | null
          last_sync_at?: string | null
          last_sync_error?: string | null
          location_id?: string
          outbound_webhook_secret?: string
          outbound_webhook_url?: string
          private_integration_token?: string | null
          private_token_prefix?: string | null
          restaurant_id?: string
          send_twilio_sms?: boolean
          updated_at?: string
          web_channel_mode?: string
          web_widget_id?: string
          web_widget_script_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_ghl_integrations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_payout_accounts: {
        Row: {
          bank_last4: string | null
          charges_enabled: boolean
          checked_at: string | null
          created_at: string
          details_submitted: boolean
          disabled_reason: string | null
          environment: string
          id: string
          payouts_enabled: boolean
          requirements_due: string[]
          restaurant_id: string
          stripe_account_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_last4?: string | null
          charges_enabled?: boolean
          checked_at?: string | null
          created_at?: string
          details_submitted?: boolean
          disabled_reason?: string | null
          environment: string
          id?: string
          payouts_enabled?: boolean
          requirements_due?: string[]
          restaurant_id: string
          stripe_account_id: string
          updated_at?: string
        }
        Update: {
          bank_last4?: string | null
          charges_enabled?: boolean
          checked_at?: string | null
          created_at?: string
          details_submitted?: boolean
          disabled_reason?: string | null
          environment?: string
          id?: string
          payouts_enabled?: boolean
          requirements_due?: string[]
          restaurant_id?: string
          stripe_account_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_payout_accounts_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          canceled_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          last_synced_at: string | null
          latest_invoice_id: string | null
          plan_key: string
          price_lookup_key: string
          restaurant_id: string
          scheduled_change_at: string | null
          scheduled_plan_key: string | null
          status: string
          stripe_checkout_session_id: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment: string
          id?: string
          last_synced_at?: string | null
          latest_invoice_id?: string | null
          plan_key: string
          price_lookup_key: string
          restaurant_id: string
          scheduled_change_at?: string | null
          scheduled_plan_key?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          last_synced_at?: string | null
          latest_invoice_id?: string | null
          plan_key?: string
          price_lookup_key?: string
          restaurant_id?: string
          scheduled_change_at?: string | null
          scheduled_plan_key?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          address_line1: string
          agent_prompt: string
          ai_paused: boolean
          allergen_policy: string
          call_quality: string
          call_recording_enabled: boolean
          call_recording_retention_days: number
          common_questions: NonNullable<Json>
          created_at: string
          created_by: string
          cuisine_type: string
          delivery_enabled: boolean
          delivery_eta_minutes: number
          delivery_fee_cents: number
          delivery_minimum_cents: number
          description: string
          greeting: string
          id: string
          is_live: boolean
          max_delivery_distance_km: number | null
          name: string
          notification_email: string
          onboarding_step: number
          package: string | null
          phone: string
          phone_number: string | null
          phone_number_sid: string | null
          pickup_enabled: boolean
          pickup_notice_minutes: number
          pickup_preparation_minutes: number
          postcode: string
          receptionist_name: string
          reservation_advance_days: number
          reservation_capacity: number
          reservation_change_notice_minutes: number
          reservation_color: string
          reservation_custom_question: string
          reservation_guest_email_required: boolean
          reservation_max_party_size: number
          reservation_min_party_size: number
          reservation_notice_minutes: number
          reservation_question_required: boolean
          reservation_requires_approval: boolean
          reservation_seating_enabled: boolean
          reservation_self_service_enabled: boolean
          reservation_slot_minutes: number
          reservations_enabled: boolean
          scheduled_pickup: boolean
          slug: string
          sms_order_confirmation_enabled: boolean
          state: string
          suburb: string
          timezone: string
          transfer_phone: string
          updated_at: string
          voice: string
        }
        ComputedFields: never
        Insert: {
          address_line1?: string
          agent_prompt?: string
          ai_paused?: boolean
          allergen_policy?: string
          call_quality?: string
          call_recording_enabled?: boolean
          call_recording_retention_days?: number
          common_questions?: NonNullable<Json>
          created_at?: string
          created_by: string
          cuisine_type?: string
          delivery_enabled?: boolean
          delivery_eta_minutes?: number
          delivery_fee_cents?: number
          delivery_minimum_cents?: number
          description?: string
          greeting?: string
          id?: string
          is_live?: boolean
          max_delivery_distance_km?: number | null
          name: string
          notification_email: string
          onboarding_step?: number
          package?: string | null
          phone?: string
          phone_number?: string | null
          phone_number_sid?: string | null
          pickup_enabled?: boolean
          pickup_notice_minutes?: number
          pickup_preparation_minutes?: number
          postcode?: string
          receptionist_name?: string
          reservation_advance_days?: number
          reservation_capacity?: number
          reservation_change_notice_minutes?: number
          reservation_color?: string
          reservation_custom_question?: string
          reservation_guest_email_required?: boolean
          reservation_max_party_size?: number
          reservation_min_party_size?: number
          reservation_notice_minutes?: number
          reservation_question_required?: boolean
          reservation_requires_approval?: boolean
          reservation_seating_enabled?: boolean
          reservation_self_service_enabled?: boolean
          reservation_slot_minutes?: number
          reservations_enabled?: boolean
          scheduled_pickup?: boolean
          slug: string
          sms_order_confirmation_enabled?: boolean
          state?: string
          suburb?: string
          timezone?: string
          transfer_phone?: string
          updated_at?: string
          voice?: string
        }
        Update: {
          address_line1?: string
          agent_prompt?: string
          ai_paused?: boolean
          allergen_policy?: string
          call_quality?: string
          call_recording_enabled?: boolean
          call_recording_retention_days?: number
          common_questions?: NonNullable<Json>
          created_at?: string
          created_by?: string
          cuisine_type?: string
          delivery_enabled?: boolean
          delivery_eta_minutes?: number
          delivery_fee_cents?: number
          delivery_minimum_cents?: number
          description?: string
          greeting?: string
          id?: string
          is_live?: boolean
          max_delivery_distance_km?: number | null
          name?: string
          notification_email?: string
          onboarding_step?: number
          package?: string | null
          phone?: string
          phone_number?: string | null
          phone_number_sid?: string | null
          pickup_enabled?: boolean
          pickup_notice_minutes?: number
          pickup_preparation_minutes?: number
          postcode?: string
          receptionist_name?: string
          reservation_advance_days?: number
          reservation_capacity?: number
          reservation_change_notice_minutes?: number
          reservation_color?: string
          reservation_custom_question?: string
          reservation_guest_email_required?: boolean
          reservation_max_party_size?: number
          reservation_min_party_size?: number
          reservation_notice_minutes?: number
          reservation_question_required?: boolean
          reservation_requires_approval?: boolean
          reservation_seating_enabled?: boolean
          reservation_self_service_enabled?: boolean
          reservation_slot_minutes?: number
          reservations_enabled?: boolean
          scheduled_pickup?: boolean
          slug?: string
          sms_order_confirmation_enabled?: boolean
          state?: string
          suburb?: string
          timezone?: string
          transfer_phone?: string
          updated_at?: string
          voice?: string
        }
        Relationships: []
      }
      seating_areas: {
        Row: {
          active: boolean
          capacity: number
          created_at: string
          id: string
          name: string
          restaurant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          capacity: number
          created_at?: string
          id?: string
          name: string
          restaurant_id: string
        }
        Update: {
          active?: boolean
          capacity?: number
          created_at?: string
          id?: string
          name?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seating_areas_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_messages: {
        Row: {
          body: string
          created_at: string
          detail: string
          from_number: string
          id: string
          kind: string
          order_id: string | null
          provider_sid: string | null
          restaurant_id: string
          status: string
          to_number: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          detail?: string
          from_number?: string
          id?: string
          kind: string
          order_id?: string | null
          provider_sid?: string | null
          restaurant_id: string
          status?: string
          to_number?: string
        }
        Update: {
          body?: string
          created_at?: string
          detail?: string
          from_number?: string
          id?: string
          kind?: string
          order_id?: string | null
          provider_sid?: string | null
          restaurant_id?: string
          status?: string
          to_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_messages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_messages_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_customers: {
        Row: {
          created_at: string
          environment: string
          id: string
          stripe_customer_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment: string
          id?: string
          stripe_customer_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          stripe_customer_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscription_coupons: {
        Row: {
          active: boolean
          amount_off_cents: number | null
          applies_to_plans: string[] | null
          code: string
          created_at: string
          created_by: string
          discount_type: string
          duration: string
          duration_in_months: number | null
          environment: string
          expires_at: string | null
          id: string
          max_redemptions: number | null
          percent_off: number | null
          redemptions_used: number
          stripe_coupon_id: string | null
          stripe_promotion_code_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_off_cents?: number | null
          applies_to_plans?: string[] | null
          code: string
          created_at?: string
          created_by: string
          discount_type: string
          duration: string
          duration_in_months?: number | null
          environment: string
          expires_at?: string | null
          id?: string
          max_redemptions?: number | null
          percent_off?: number | null
          redemptions_used?: number
          stripe_coupon_id?: string | null
          stripe_promotion_code_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          amount_off_cents?: number | null
          applies_to_plans?: string[] | null
          code?: string
          created_at?: string
          created_by?: string
          discount_type?: string
          duration?: string
          duration_in_months?: number | null
          environment?: string
          expires_at?: string | null
          id?: string
          max_redemptions?: number | null
          percent_off?: number | null
          redemptions_used?: number
          stripe_coupon_id?: string | null
          stripe_promotion_code_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      subscription_plan_prices: {
        Row: {
          complete_cents: number
          complete_stripe_price_id: string | null
          environment: string
          growth_cents: number
          growth_stripe_price_id: string | null
          starter_cents: number
          starter_stripe_price_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          complete_cents: number
          complete_stripe_price_id?: string | null
          environment: string
          growth_cents: number
          growth_stripe_price_id?: string | null
          starter_cents: number
          starter_stripe_price_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          complete_cents?: number
          complete_stripe_price_id?: string | null
          environment?: string
          growth_cents?: number
          growth_stripe_price_id?: string | null
          starter_cents?: number
          starter_stripe_price_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          restaurant_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          restaurant_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          restaurant_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_access_tokens: {
        Row: {
          call_id: string | null
          created_at: string
          expires_at: string
          id: string
          restaurant_id: string
          token_hash: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          call_id?: string | null
          created_at?: string
          expires_at: string
          id?: string
          restaurant_id: string
          token_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          call_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          restaurant_id?: string
          token_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_access_tokens_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_access_tokens_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_operations: {
        Row: {
          call_id: string | null
          caller_confirmed: boolean
          created_at: string
          error_message: string | null
          id: string
          operation_type: string
          payload: NonNullable<Json>
          restaurant_id: string
          result_id: string | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          call_id?: string | null
          caller_confirmed?: boolean
          created_at?: string
          error_message?: string | null
          id?: string
          operation_type: string
          payload: NonNullable<Json>
          restaurant_id: string
          result_id?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          call_id?: string | null
          caller_confirmed?: boolean
          created_at?: string
          error_message?: string | null
          id?: string
          operation_type?: string
          payload?: NonNullable<Json>
          restaurant_id?: string
          result_id?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "voice_operations_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_operations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_overview_stats: {
        Args: { _from: string; _to: string; _tz?: string }
        Returns: Json
      }
      admin_restaurant_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          calls_7d: number
          first_phone_call_at: string
          hours_days: number
          last_call_at: string
          last_order_at: string
          menu_items: number
          orders_7d: number
          restaurant_id: string
        }[]
      }
      create_restaurant: {
        Args: { _name: string; _notification_email: string }
        Returns: {
          address_line1: string
          agent_prompt: string
          ai_paused: boolean
          allergen_policy: string
          call_quality: string
          call_recording_enabled: boolean
          call_recording_retention_days: number
          common_questions: NonNullable<Json>
          created_at: string
          created_by: string
          cuisine_type: string
          delivery_enabled: boolean
          delivery_eta_minutes: number
          delivery_fee_cents: number
          delivery_minimum_cents: number
          description: string
          greeting: string
          id: string
          is_live: boolean
          max_delivery_distance_km: number | null
          name: string
          notification_email: string
          onboarding_step: number
          package: string | null
          phone: string
          phone_number: string | null
          phone_number_sid: string | null
          pickup_enabled: boolean
          pickup_notice_minutes: number
          pickup_preparation_minutes: number
          postcode: string
          receptionist_name: string
          reservation_advance_days: number
          reservation_capacity: number
          reservation_change_notice_minutes: number
          reservation_color: string
          reservation_custom_question: string
          reservation_guest_email_required: boolean
          reservation_max_party_size: number
          reservation_min_party_size: number
          reservation_notice_minutes: number
          reservation_question_required: boolean
          reservation_requires_approval: boolean
          reservation_seating_enabled: boolean
          reservation_self_service_enabled: boolean
          reservation_slot_minutes: number
          reservations_enabled: boolean
          scheduled_pickup: boolean
          slug: string
          sms_order_confirmation_enabled: boolean
          state: string
          suburb: string
          timezone: string
          transfer_phone: string
          updated_at: string
          voice: string
        }
        SetofOptions: {
          from: "*"
          to: "restaurants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_restaurant_role: {
        Args: {
          _restaurant_id: string
          _roles: Database["public"]["Enums"]["app_role"][]
        }
        Returns: boolean
      }
      notify_restaurant: {
        Args: {
          _body: string
          _event: string
          _link: string
          _owners_only: boolean
          _restaurant_id: string
          _title: string
        }
        Returns: undefined
      }
      notify_restaurant_event: {
        Args: {
          _body: string
          _event: string
          _link: string
          _owners_only: boolean
          _record_id: string
          _restaurant_id: string
          _title: string
        }
        Returns: undefined
      }
      user_restaurant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
    }
    Enums: {
      app_role: "owner" | "staff"
      order_status:
        | "new"
        | "accepted"
        | "preparing"
        | "ready"
        | "completed"
        | "cancelled"
      order_type: "pickup" | "delivery"
      reservation_status:
        | "confirmed"
        | "arrived"
        | "completed"
        | "cancelled"
        | "pending"
        | "rejected"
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
      app_role: ["owner", "staff"],
      order_status: [
        "new",
        "accepted",
        "preparing",
        "ready",
        "completed",
        "cancelled",
      ],
      order_type: ["pickup", "delivery"],
      reservation_status: [
        "confirmed",
        "arrived",
        "completed",
        "cancelled",
        "pending",
        "rejected",
      ],
    },
  },
} as const
