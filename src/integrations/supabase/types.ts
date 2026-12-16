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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ai_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          thread_id: string
          user_id?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_chat_threads: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          campaign_label: string | null
          changed_at: string
          changed_by: string | null
          changed_by_email: string | null
          changed_by_role: string | null
          cooperative_id: string | null
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          registre: string | null
          registre_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          campaign_label?: string | null
          changed_at?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_role?: string | null
          cooperative_id?: string | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          registre?: string | null
          registre_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          campaign_label?: string | null
          changed_at?: string
          changed_by?: string | null
          changed_by_email?: string | null
          changed_by_role?: string | null
          cooperative_id?: string | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          registre?: string | null
          registre_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      cooperatives: {
        Row: {
          acronym: string | null
          address: string | null
          certification_type:
            | Database["public"]["Enums"]["certification_type"]
            | null
          city: string | null
          country: string | null
          created_at: string
          deleted_at: string | null
          estimated_producers: number | null
          id: string
          logo_path: string | null
          manager_name: string | null
          name: string
          official_email: string | null
          phone: string | null
          president_name: string | null
          rccm: string | null
          region: string | null
          subscription_period_months: number
          subscription_price_xof: number
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          tax_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acronym?: string | null
          address?: string | null
          certification_type?:
            | Database["public"]["Enums"]["certification_type"]
            | null
          city?: string | null
          country?: string | null
          created_at?: string
          deleted_at?: string | null
          estimated_producers?: number | null
          id?: string
          logo_path?: string | null
          manager_name?: string | null
          name: string
          official_email?: string | null
          phone?: string | null
          president_name?: string | null
          rccm?: string | null
          region?: string | null
          subscription_period_months?: number
          subscription_price_xof?: number
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          tax_number?: string | null
          updated_at?: string
        }
        Update: {
          acronym?: string | null
          address?: string | null
          certification_type?:
            | Database["public"]["Enums"]["certification_type"]
            | null
          city?: string | null
          country?: string | null
          created_at?: string
          deleted_at?: string | null
          estimated_producers?: number | null
          id?: string
          logo_path?: string | null
          manager_name?: string | null
          name?: string
          official_email?: string | null
          phone?: string | null
          president_name?: string | null
          rccm?: string | null
          region?: string | null
          subscription_period_months?: number
          subscription_price_xof?: number
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          tax_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      deliveries: {
        Row: {
          campaign_label: string
          created_at: string
          delivery_date: string
          id: string
          net_weight: number
          num_bags: number
          producer_id: string
          receipt_number: string
          registre_id: string
          shipment_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_label: string
          created_at?: string
          delivery_date: string
          id?: string
          net_weight: number
          num_bags: number
          producer_id: string
          receipt_number: string
          registre_id: string
          shipment_id: string
        }
        Update: {
          campaign_label?: string
          created_at?: string
          delivery_date?: string
          id?: string
          net_weight?: number
          num_bags?: number
          producer_id?: string
          receipt_number?: string
          registre_id?: string
          shipment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_producer_id_fkey"
            columns: ["producer_id"]
            isOneToOne: false
            referencedRelation: "producers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      disabled_sections: {
        Row: {
          campaign_label: string
          disabled_at: string
          id: string
          registre_id: string
          section_name: string
        }
        ComputedFields: never
        Insert: {
          campaign_label: string
          disabled_at?: string
          id?: string
          registre_id: string
          section_name: string
        }
        Update: {
          campaign_label?: string
          disabled_at?: string
          id?: string
          registre_id?: string
          section_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "disabled_sections_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
        ]
      }
      geospatial_comments: {
        Row: {
          author_id: string
          author_role: string | null
          content: string
          created_at: string
          id: string
          is_internal: boolean
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          author_role?: string | null
          content: string
          created_at?: string
          id?: string
          is_internal?: boolean
          request_id: string
        }
        Update: {
          author_id?: string
          author_role?: string | null
          content?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "geospatial_comments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "geospatial_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      geospatial_files: {
        Row: {
          comment: string | null
          created_at: string
          detected_format: string
          file_category: string
          file_name: string
          file_size_bytes: number
          id: string
          mime_type: string | null
          request_id: string
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          detected_format: string
          file_category: string
          file_name: string
          file_size_bytes: number
          id?: string
          mime_type?: string | null
          request_id: string
          storage_path: string
          uploaded_by?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          detected_format?: string
          file_category?: string
          file_name?: string
          file_size_bytes?: number
          id?: string
          mime_type?: string | null
          request_id?: string
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "geospatial_files_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "geospatial_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      geospatial_history: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          request_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "geospatial_history_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "geospatial_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      geospatial_requests: {
        Row: {
          cooperative_id: string
          created_at: string
          created_by: string
          description: string | null
          id: string
          is_archived: boolean
          notification_error: string | null
          publication_notified_at: string | null
          published_at: string | null
          published_by: string | null
          return_comment: string | null
          status: string
          submission_notified_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cooperative_id: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_archived?: boolean
          notification_error?: string | null
          publication_notified_at?: string | null
          published_at?: string | null
          published_by?: string | null
          return_comment?: string | null
          status?: string
          submission_notified_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          cooperative_id?: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          is_archived?: boolean
          notification_error?: string | null
          publication_notified_at?: string | null
          published_at?: string | null
          published_by?: string | null
          return_comment?: string | null
          status?: string
          submission_notified_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "geospatial_requests_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      login_events: {
        Row: {
          created_at: string
          email: string | null
          id: string
          ip: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          ip?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          ip?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      lot_counters: {
        Row: {
          campaign_label: string
          created_at: string
          id: string
          last_lot_number: number
          registre_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_label: string
          created_at?: string
          id?: string
          last_lot_number?: number
          registre_id: string
          updated_at?: string
        }
        Update: {
          campaign_label?: string
          created_at?: string
          id?: string
          last_lot_number?: number
          registre_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_counters_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          link: string | null
          message: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string | null
          read_at?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      partners: {
        Row: {
          contact: string | null
          cooperative_id: string
          created_at: string
          deleted_at: string | null
          id: string
          logo_path: string | null
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          cooperative_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          logo_path?: string | null
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          contact?: string | null
          cooperative_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          logo_path?: string | null
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partners_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      producer_bonus_results: {
        Row: {
          calculated_bonus: number
          campaign_label: string
          created_at: string
          id: string
          period_end: string
          period_start: string
          producer_id: string
          rate: number
          registre_id: string
          setting_id: string | null
          volume_delivered: number
        }
        ComputedFields: never
        Insert: {
          calculated_bonus?: number
          campaign_label: string
          created_at?: string
          id?: string
          period_end: string
          period_start: string
          producer_id: string
          rate?: number
          registre_id: string
          setting_id?: string | null
          volume_delivered?: number
        }
        Update: {
          calculated_bonus?: number
          campaign_label?: string
          created_at?: string
          id?: string
          period_end?: string
          period_start?: string
          producer_id?: string
          rate?: number
          registre_id?: string
          setting_id?: string | null
          volume_delivered?: number
        }
        Relationships: [
          {
            foreignKeyName: "producer_bonus_results_producer_id_fkey"
            columns: ["producer_id"]
            isOneToOne: false
            referencedRelation: "producers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producer_bonus_results_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producer_bonus_results_setting_id_fkey"
            columns: ["setting_id"]
            isOneToOne: false
            referencedRelation: "producer_bonus_settings"
            referencedColumns: ["id"]
          },
        ]
      }
      producer_bonus_settings: {
        Row: {
          amount: number
          bonus_type: string
          campaign_label: string
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          label: string | null
          registre_id: string
          section: string | null
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bonus_type: string
          campaign_label: string
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          label?: string | null
          registre_id: string
          section?: string | null
          start_date: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bonus_type?: string
          campaign_label?: string
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          label?: string | null
          registre_id?: string
          section?: string | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "producer_bonus_settings_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
        ]
      }
      producer_registry: {
        Row: {
          actif: boolean
          campaign_label: string
          carte_ccc: string | null
          cni: string | null
          code_plantation: string
          code_producteur: string | null
          created_at: string
          id: string
          latitude: number | null
          longitude: number | null
          nom: string | null
          nom_complet: string
          num_men: number | null
          num_women: number | null
          numero_producteur: string | null
          potentiel_livraison: number
          potentiel_restant: number
          prenom: string | null
          registre_id: string
          section: string
          sexe: string | null
          surface_cacao_totale: number | null
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          campaign_label: string
          carte_ccc?: string | null
          cni?: string | null
          code_plantation: string
          code_producteur?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          nom?: string | null
          nom_complet: string
          num_men?: number | null
          num_women?: number | null
          numero_producteur?: string | null
          potentiel_livraison?: number
          potentiel_restant?: number
          prenom?: string | null
          registre_id: string
          section: string
          sexe?: string | null
          surface_cacao_totale?: number | null
        }
        Update: {
          actif?: boolean
          campaign_label?: string
          carte_ccc?: string | null
          cni?: string | null
          code_plantation?: string
          code_producteur?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          nom?: string | null
          nom_complet?: string
          num_men?: number | null
          num_women?: number | null
          numero_producteur?: string | null
          potentiel_livraison?: number
          potentiel_restant?: number
          prenom?: string | null
          registre_id?: string
          section?: string
          sexe?: string | null
          surface_cacao_totale?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "producer_registry_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
        ]
      }
      producers: {
        Row: {
          campaign_label: string
          carte_ccc: string | null
          commentaire: string | null
          created_at: string
          deleted_at: string | null
          delivery_potential: number
          full_name: string
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          national_id: string | null
          nom: string | null
          num_men: number | null
          num_plots: number | null
          num_women: number | null
          plantation_area: number | null
          plantation_code: string
          prenom: string | null
          producer_code: string | null
          producer_number: string | null
          registre_id: string
          remaining_potential: number
          section: string
          sexe: string | null
          total_cocoa_area: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_label: string
          carte_ccc?: string | null
          commentaire?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_potential?: number
          full_name: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          national_id?: string | null
          nom?: string | null
          num_men?: number | null
          num_plots?: number | null
          num_women?: number | null
          plantation_area?: number | null
          plantation_code: string
          prenom?: string | null
          producer_code?: string | null
          producer_number?: string | null
          registre_id: string
          remaining_potential?: number
          section: string
          sexe?: string | null
          total_cocoa_area?: number | null
          updated_at?: string
        }
        Update: {
          campaign_label?: string
          carte_ccc?: string | null
          commentaire?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_potential?: number
          full_name?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          national_id?: string | null
          nom?: string | null
          num_men?: number | null
          num_plots?: number | null
          num_women?: number | null
          plantation_area?: number | null
          plantation_code?: string
          prenom?: string | null
          producer_code?: string | null
          producer_number?: string | null
          registre_id?: string
          remaining_potential?: number
          section?: string
          sexe?: string | null
          total_cocoa_area?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "producers_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          email: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          code: string | null
          cooperative_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          cooperative_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          code?: string | null
          cooperative_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      rapports_envoyes: {
        Row: {
          date_envoi: string
          destinataires: string[]
          donnees_rapport: Json | null
          id: string
          message_erreur: string | null
          statut: string
        }
        ComputedFields: never
        Insert: {
          date_envoi?: string
          destinataires: string[]
          donnees_rapport?: Json | null
          id?: string
          message_erreur?: string | null
          statut?: string
        }
        Update: {
          date_envoi?: string
          destinataires?: string[]
          donnees_rapport?: Json | null
          id?: string
          message_erreur?: string | null
          statut?: string
        }
        Relationships: []
      }
      registres: {
        Row: {
          address: string | null
          code: string | null
          cooperative_id: string
          created_at: string
          id: string
          name: string
          phone: string | null
          responsable: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          code?: string | null
          cooperative_id: string
          created_at?: string
          id?: string
          name: string
          phone?: string | null
          responsable?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          code?: string | null
          cooperative_id?: string
          created_at?: string
          id?: string
          name?: string
          phone?: string | null
          responsable?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registres_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      reports_ppt_history: {
        Row: {
          campaign_label: string | null
          campaign_name: string | null
          created_at: string
          file_name: string
          id: string
          params: NonNullable<Json>
          registres: string[] | null
          type_rapport: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_label?: string | null
          campaign_name?: string | null
          created_at?: string
          file_name: string
          id?: string
          params?: NonNullable<Json>
          registres?: string[] | null
          type_rapport: string
          user_id?: string
        }
        Update: {
          campaign_label?: string | null
          campaign_name?: string | null
          created_at?: string
          file_name?: string
          id?: string
          params?: NonNullable<Json>
          registres?: string[] | null
          type_rapport?: string
          user_id?: string
        }
        Relationships: []
      }
      shipment_excel_templates: {
        Row: {
          coop_logo_path: string | null
          cooperative_id: string
          created_at: string
          created_by: string | null
          custom_footer: string | null
          custom_header: string | null
          description: string | null
          id: string
          is_active: boolean
          is_default: boolean
          logo_position: string
          partner_id: string | null
          partner_logo_path: string | null
          registre_id: string | null
          show_bill_of_lading: boolean
          show_departure_date: boolean
          show_destination: boolean
          show_driver: boolean
          show_num_bags: boolean
          show_num_producers: boolean
          show_partner: boolean
          show_partner_logo: boolean
          show_project: boolean
          show_total_weight: boolean
          show_trailer: boolean
          show_truck: boolean
          slogan: string | null
          subtitle: string | null
          template_name: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coop_logo_path?: string | null
          cooperative_id: string
          created_at?: string
          created_by?: string | null
          custom_footer?: string | null
          custom_header?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          logo_position?: string
          partner_id?: string | null
          partner_logo_path?: string | null
          registre_id?: string | null
          show_bill_of_lading?: boolean
          show_departure_date?: boolean
          show_destination?: boolean
          show_driver?: boolean
          show_num_bags?: boolean
          show_num_producers?: boolean
          show_partner?: boolean
          show_partner_logo?: boolean
          show_project?: boolean
          show_total_weight?: boolean
          show_trailer?: boolean
          show_truck?: boolean
          slogan?: string | null
          subtitle?: string | null
          template_name?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          coop_logo_path?: string | null
          cooperative_id?: string
          created_at?: string
          created_by?: string | null
          custom_footer?: string | null
          custom_header?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          logo_position?: string
          partner_id?: string | null
          partner_logo_path?: string | null
          registre_id?: string | null
          show_bill_of_lading?: boolean
          show_departure_date?: boolean
          show_destination?: boolean
          show_driver?: boolean
          show_num_bags?: boolean
          show_num_producers?: boolean
          show_partner?: boolean
          show_partner_logo?: boolean
          show_project?: boolean
          show_total_weight?: boolean
          show_trailer?: boolean
          show_truck?: boolean
          slogan?: string | null
          subtitle?: string | null
          template_name?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_excel_templates_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_excel_templates_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_excel_templates_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          avg_bag_weight: number
          campaign_label: string | null
          client_request_id: string | null
          connaissement: string | null
          created_at: string
          deleted_at: string | null
          delivery_end: string
          delivery_start: string
          departure_date: string | null
          destination: string
          driver_name: string | null
          id: string
          is_cancelled: boolean
          lot_number: string | null
          partner_id: string | null
          project: string
          project_id: string | null
          registre_id: string
          status: string
          template_id: string | null
          total_bags: number
          total_weight: number
          trailer_number: string | null
          trashed_deliveries: Json | null
          truck_number: string | null
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          avg_bag_weight: number
          campaign_label?: string | null
          client_request_id?: string | null
          connaissement?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_end: string
          delivery_start: string
          departure_date?: string | null
          destination: string
          driver_name?: string | null
          id?: string
          is_cancelled?: boolean
          lot_number?: string | null
          partner_id?: string | null
          project: string
          project_id?: string | null
          registre_id: string
          status?: string
          template_id?: string | null
          total_bags: number
          total_weight: number
          trailer_number?: string | null
          trashed_deliveries?: Json | null
          truck_number?: string | null
          zone?: string | null
        }
        Update: {
          avg_bag_weight?: number
          campaign_label?: string | null
          client_request_id?: string | null
          connaissement?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_end?: string
          delivery_start?: string
          departure_date?: string | null
          destination?: string
          driver_name?: string | null
          id?: string
          is_cancelled?: boolean
          lot_number?: string | null
          partner_id?: string | null
          project?: string
          project_id?: string | null
          registre_id?: string
          status?: string
          template_id?: string | null
          total_bags?: number
          total_weight?: number
          trailer_number?: string | null
          trashed_deliveries?: Json | null
          truck_number?: string | null
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shipments_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "shipment_excel_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount_xof: number
          cooperative_id: string
          created_at: string
          created_by: string | null
          id: string
          invoice_number: string | null
          invoice_sent_at: string | null
          operator_reference: string | null
          paid_at: string | null
          payment_method: string | null
          period_end: string | null
          period_months: number
          period_start: string | null
          status: string
          transaction_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_xof: number
          cooperative_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_number?: string | null
          invoice_sent_at?: string | null
          operator_reference?: string | null
          paid_at?: string | null
          payment_method?: string | null
          period_end?: string | null
          period_months: number
          period_start?: string | null
          status?: string
          transaction_id: string
          updated_at?: string
        }
        Update: {
          amount_xof?: number
          cooperative_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          invoice_number?: string | null
          invoice_sent_at?: string | null
          operator_reference?: string | null
          paid_at?: string | null
          payment_method?: string | null
          period_end?: string | null
          period_months?: number
          period_start?: string | null
          status?: string
          transaction_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          amount: number | null
          cooperative_id: string
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          payment_date: string | null
          plan_name: string
          start_date: string
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          cooperative_id: string
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          payment_date?: string | null
          plan_name: string
          start_date: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          amount?: number | null
          cooperative_id?: string
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          payment_date?: string | null
          plan_name?: string
          start_date?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      support_sessions: {
        Row: {
          cooperative_id: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cooperative_id: string
          started_at?: string
          user_id: string
        }
        Update: {
          cooperative_id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_sessions_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      user_cooperatives: {
        Row: {
          cooperative_id: string
          created_at: string
          id: string
          is_primary_admin: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cooperative_id: string
          created_at?: string
          id?: string
          is_primary_admin?: boolean
          user_id: string
        }
        Update: {
          cooperative_id?: string
          created_at?: string
          id?: string
          is_primary_admin?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_cooperatives_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      user_registres: {
        Row: {
          created_at: string
          id: string
          registre_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          registre_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          registre_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_registres_registre_id_fkey"
            columns: ["registre_id"]
            isOneToOne: false
            referencedRelation: "registres"
            referencedColumns: ["id"]
          },
        ]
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
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allocate_lot_number: {
        Args: { p_campaign_label: string; p_registre: string }
        Returns: number
      }
      campaign_registre_ids: {
        Args: { p_campaign_label: string }
        Returns: {
          registre_id: string
        }[]
      }
      can_access_registre: { Args: { _registre_id: string }; Returns: boolean }
      can_write_registre: { Args: { _registre_id: string }; Returns: boolean }
      compute_campaign_label: { Args: { d: string }; Returns: string }
      coop_subscription_active: { Args: { _coop_id: string }; Returns: boolean }
      create_cooperative_with_admin:
        | {
            Args: {
              p_coop: Json
              p_full_name: string
              p_phone: string
              p_user_id: string
            }
            Returns: string
          }
        | {
            Args: {
              p_coop: Json
              p_full_name: string
              p_phone: string
              p_plan?: string
              p_sub_end?: string
              p_sub_start?: string
              p_user_id: string
            }
            Returns: string
          }
      create_registre_for_import: {
        Args: { p_cooperative_id: string; p_name: string }
        Returns: string
      }
      create_shipment_with_deliveries: {
        Args: { p_deliveries: Json; p_shipment: Json }
        Returns: string
      }
      current_support_cooperative: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      delete_registre: { Args: { _registre_id: string }; Returns: undefined }
      delete_shipment: { Args: { _shipment_id: string }; Returns: undefined }
      enter_cooperative: {
        Args: { _cooperative_id: string }
        Returns: undefined
      }
      exit_cooperative: { Args: Record<PropertyKey, never>; Returns: undefined }
      geo_set_archived: {
        Args: { _archived: boolean; _request_id: string }
        Returns: undefined
      }
      get_dashboard_stats_by_registre: {
        Args: { p_campaign_label?: string; p_registre_id: string }
        Returns: {
          nb_chargements: number
          nb_producteurs: number
          poids_livre: number
          potentiel_restant: number
          potentiel_total: number
        }[]
      }
      get_max_receipt_number: {
        Args: { p_registre_id: string }
        Returns: string
      }
      get_subscription_status: { Args: { _coop_id: string }; Returns: string }
      get_super_admin_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_coops: number
          expired_coops: number
          suspended_coops: number
          total_coops: number
          total_producers: number
          total_registres: number
          total_users: number
          trial_coops: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_coop_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_primary_coop_admin: {
        Args: { _coop_id: string; _user_id: string }
        Returns: boolean
      }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_campaign_labels: {
        Args: Record<PropertyKey, never>
        Returns: {
          campaign_label: string
        }[]
      }
      log_login_event: { Args: { p_user_agent?: string }; Returns: undefined }
      my_cooperative_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      my_registre_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      next_invoice_number: { Args: Record<PropertyKey, never>; Returns: string }
      producer_potentials_by_registre: {
        Args: { p_campaign_label?: string }
        Returns: {
          delivery_potential: number
          producer_count: number
          registre_id: string
          remaining_potential: number
        }[]
      }
      recompute_potentials: {
        Args: { _campaign_label?: string; _registre_id?: string }
        Returns: number
      }
      recompute_producer_potential: {
        Args: { _producer_id: string }
        Returns: undefined
      }
      restore_shipment: { Args: { _shipment_id: string }; Returns: undefined }
      shares_my_cooperative: { Args: { _user_id: string }; Returns: boolean }
      update_shipment_quantities: {
        Args: {
          _rows: Json
          _shipment_id: string
          _total_bags: number
          _total_weight: number
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "super_admin" | "coop_admin" | "agent"
      certification_type: "fairtrade" | "rainforest" | "eudr" | "ordinaire"
      subscription_status: "trial" | "active" | "suspended" | "expired"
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
      app_role: ["super_admin", "coop_admin", "agent"],
      certification_type: ["fairtrade", "rainforest", "eudr", "ordinaire"],
      subscription_status: ["trial", "active", "suspended", "expired"],
    },
  },
} as const
