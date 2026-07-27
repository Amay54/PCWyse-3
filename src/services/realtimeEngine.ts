/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import { RealtimeChannel } from '@supabase/supabase-js';

export interface ResilientSubscriptionOptions {
  channelName: string;
  tableName: string;
  filter?: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  onPayload: (payload: any) => void;
  onPollingFallback?: () => void;
}

class RealtimeEngine {
  private activeChannels: Map<string, RealtimeChannel> = new Map();
  private heartbeatTimers: Map<string, any> = new Map();
  private pollingTimers: Map<string, any> = new Map();

  /**
   * Subscribes to a Supabase Realtime Channel with automatic 30s heartbeat & HTTP polling fallback.
   */
  subscribeResilient(options: ResilientSubscriptionOptions): () => void {
    const { channelName, tableName, filter, event = '*', onPayload, onPollingFallback } = options;

    // Remove existing channel if present
    this.unsubscribe(channelName);

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes' as any,
        {
          event,
          schema: 'public',
          table: tableName,
          filter,
        },
        (payload) => {
          onPayload(payload);
        }
      )
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          console.log(`[RealtimeEngine] Channel ${channelName} connected cleanly.`);
          this.stopPollingFallback(channelName);
        } else if (status === 'CLOSED' || status === 'TIMED_OUT' || err) {
          console.warn(`[RealtimeEngine] Channel ${channelName} disconnected (${status}). Triggering HTTP polling fallback.`);
          this.startPollingFallback(channelName, onPollingFallback);
        }
      });

    this.activeChannels.set(channelName, channel);

    // Setup 30-second Heartbeat Health Check
    const heartbeatTimer = setInterval(() => {
      const currentChannel = this.activeChannels.get(channelName);
      if (!currentChannel || (currentChannel as any).state === 'closed') {
        console.warn(`[RealtimeEngine] 30s Heartbeat detected dead channel (${channelName}). Reconnecting...`);
        this.startPollingFallback(channelName, onPollingFallback);
        // Attempt reconnect
        channel.subscribe();
      }
    }, 30000);

    this.heartbeatTimers.set(channelName, heartbeatTimer);

    // Return cleanup function
    return () => this.unsubscribe(channelName);
  }

  private startPollingFallback(channelName: string, callback?: () => void) {
    if (this.pollingTimers.has(channelName)) return;
    if (callback) callback(); // Initial immediate fetch

    // Poll every 10 seconds while WebSocket is down
    const timer = setInterval(() => {
      if (callback) callback();
    }, 10000);

    this.pollingTimers.set(channelName, timer);
  }

  private stopPollingFallback(channelName: string) {
    if (this.pollingTimers.has(channelName)) {
      clearInterval(this.pollingTimers.get(channelName));
      this.pollingTimers.delete(channelName);
      console.log(`[RealtimeEngine] WebSocket recovered for ${channelName}. HTTP polling stopped.`);
    }
  }

  /**
   * Unsubscribes and cleans up channel resources.
   */
  unsubscribe(channelName: string): void {
    const channel = this.activeChannels.get(channelName);
    if (channel) {
      supabase.removeChannel(channel);
      this.activeChannels.delete(channelName);
    }
    if (this.heartbeatTimers.has(channelName)) {
      clearInterval(this.heartbeatTimers.get(channelName));
      this.heartbeatTimers.delete(channelName);
    }
    this.stopPollingFallback(channelName);
  }
}

export const realtimeEngine = new RealtimeEngine();
export default realtimeEngine;
