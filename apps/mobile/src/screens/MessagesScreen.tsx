import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import {
  getMobileAccessToken,
  getMobileApiOrigin,
  mobileApi,
  mobileFileUrl,
  uploadMobileChatFile,
  type MobileChatConversation,
  type MobileChatMessage,
} from '../lib/apiClient';
import { useAuth } from '../auth/AuthContext';
import { AppModal } from '../components/AppModal';
import { theme } from '../theme/tokens';

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function AttachmentBubble({ msg }: { msg: MobileChatMessage }) {
  const url = msg.attachmentUrl ? mobileFileUrl(msg.attachmentUrl) : '';
  if (!url) return null;
  if (msg.attachmentType === 'image') {
    return (
      <Pressable onPress={() => void Linking.openURL(url)}>
        <Image source={{ uri: url }} style={styles.attImage} resizeMode="cover" />
      </Pressable>
    );
  }
  const icon = msg.attachmentType === 'video' ? 'videocam-outline' : 'document-attach-outline';
  return (
    <Pressable
      onPress={() => void Linking.openURL(url)}
      style={styles.attFile}
    >
      <Ionicons name={icon as never} size={18} color={theme.colors.goldAccent} />
      <Text numberOfLines={1} style={styles.attFileText}>
        {msg.attachmentName ?? (msg.attachmentType === 'video' ? 'Video' : 'File')}
      </Text>
    </Pressable>
  );
}

export function MessagesScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<FlatList<MobileChatMessage>>(null);

  const conversationsQuery = useQuery({
    queryKey: ['mobile-chat-conversations'],
    queryFn: () => mobileApi.listChatConversations().then((r) => r.data),
    refetchInterval: 15000,
  });
  const contactsQuery = useQuery({
    queryKey: ['mobile-chat-contacts'],
    queryFn: () => mobileApi.listChatContacts().then((r) => r.data),
  });

  const activeConv =
    (conversationsQuery.data ?? []).find((c) => c.id === activeId) ?? null;

  const messagesQuery = useQuery({
    queryKey: ['mobile-chat-messages', activeId],
    queryFn: () =>
      activeId
        ? mobileApi.listChatMessages(activeId).then((r) => r.data)
        : Promise.resolve([]),
    enabled: Boolean(activeId),
  });
  const messages = messagesQuery.data ?? [];

  // Socket realtime
  useEffect(() => {
    const token = getMobileAccessToken();
    if (!token) return;
    const socket = io(getMobileApiOrigin(), {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('chat:message', (msg: MobileChatMessage) => {
      if (msg.conversationId === activeId) {
        queryClient.setQueryData<MobileChatMessage[]>(
          ['mobile-chat-messages', activeId],
          (old) => {
            if (!old) return [msg];
            if (old.some((m) => m.id === msg.id)) return old;
            return [...old, msg];
          }
        );
      }
      void queryClient.invalidateQueries({
        queryKey: ['mobile-chat-conversations'],
      });
    });
    socket.on('chat:updated', () => {
      void queryClient.invalidateQueries({
        queryKey: ['mobile-chat-conversations'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['mobile-chat-messages', activeId],
      });
    });
    socket.on('connect', () => {
      if (activeId) socket.emit('chat:join', { conversationId: activeId });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    if (activeId) socketRef.current?.emit('chat:join', { conversationId: activeId });
  }, [activeId]);

  useEffect(() => {
    if (messages.length) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    }
  }, [messages.length, activeId]);

  const sendMut = useMutation({
    mutationFn: (input: {
      body?: string;
      attachmentUrl?: string;
      attachmentType?: 'image' | 'video' | 'file';
      attachmentName?: string;
    }) => mobileApi.sendChatMessage(activeId!, input),
    onSuccess: () => {
      setDraft('');
      void queryClient.invalidateQueries({
        queryKey: ['mobile-chat-messages', activeId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['mobile-chat-conversations'],
      });
    },
  });

  const openMut = useMutation({
    mutationFn: (userId: string) => mobileApi.openChatConversation(userId),
    onSuccess: async (res) => {
      setActiveId(res.data.id);
      await queryClient.invalidateQueries({
        queryKey: ['mobile-chat-conversations'],
      });
    },
  });

  const contacts = contactsQuery.data ?? [];
  const convPartnerIds = new Set(
    (conversationsQuery.data ?? []).map((c) => c.partner.id)
  );
  const newContacts = contacts.filter((c) => !convPartnerIds.has(c.id));

  const handleSend = () => {
    const body = draft.trim();
    if (!body || !activeId || sendMut.isPending) return;
    sendMut.mutate({ body });
  };

  const handlePickedMedia = async (asset: {
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
  }) => {
    if (!activeId || !asset.uri) return;
    setUploading(true);
    try {
      const up = await uploadMobileChatFile({
        uri: asset.uri,
        name: asset.fileName ?? undefined,
        mimeType: asset.mimeType ?? undefined,
      });
      sendMut.mutate({
        attachmentUrl: up.url,
        attachmentType: up.type,
        attachmentName: up.name,
      });
    } catch (err) {
      Alert.alert(
        'Upload failed',
        err instanceof Error ? err.message : 'Could not send the file. Please try again.'
      );
    } finally {
      setUploading(false);
      setAttachOpen(false);
    }
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    const a = res.assets?.[0];
    if (a && !res.canceled) {
      await handlePickedMedia({
        uri: a.uri,
        fileName: a.fileName ?? undefined,
        mimeType: a.mimeType ?? undefined,
      });
    }
  };

  const pickVideo = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 0.8,
    });
    const a = res.assets?.[0];
    if (a && !res.canceled) {
      await handlePickedMedia({
        uri: a.uri,
        fileName: a.fileName ?? undefined,
        mimeType: a.mimeType ?? undefined,
      });
    }
  };

  const pickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    const a = res.assets?.[0];
    if (a && !res.canceled) {
      await handlePickedMedia({
        uri: a.uri,
        fileName: a.name,
        mimeType: a.mimeType ?? undefined,
      });
    }
  };

  // ---- Chat pane ----
  if (activeConv) {
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <View style={styles.chatHeader}>
          <Pressable onPress={() => setActiveId(null)} hitSlop={8} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.avatarSmall}>
            <Text style={styles.avatarSmallText}>
              {activeConv.partner.fullName.slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.chatTitle}>
              {activeConv.partner.fullName}
            </Text>
            <Text numberOfLines={1} style={styles.chatSub}>
              {activeConv.partner.farmhouses.join(', ') || 'Roamio Team'}
            </Text>
          </View>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.msgList}
          renderItem={({ item, index }) => {
            const mine = item.senderId === user?.id;
            const prev = index > 0 ? messages[index - 1] : null;
            const showDay = !prev || dayLabel(prev.createdAt) !== dayLabel(item.createdAt);
            return (
              <View>
                {showDay && (
                  <Text style={styles.daySep}>{dayLabel(item.createdAt)}</Text>
                )}
                <View style={[styles.msgRow, mine && styles.msgRowMine]}>
                  <View
                    style={[
                      styles.bubble,
                      mine ? styles.bubbleMine : styles.bubbleTheirs,
                    ]}
                  >
                    {!mine && (
                      <Text style={styles.bubbleSender}>{item.senderName}</Text>
                    )}
                    {Boolean(item.body) && (
                      <Text style={[styles.bubbleText, mine && { color: '#FFFFFF' }]}>
                        {item.body}
                      </Text>
                    )}
                    {item.attachmentUrl && <AttachmentBubble msg={item} />}
                    <Text
                      style={[
                        styles.bubbleTime,
                        mine ? { color: 'rgba(255,255,255,0.7)' } : {},
                      ]}
                    >
                      {timeLabel(item.createdAt)}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyChat}>
              {messagesQuery.isLoading ? 'Loading…' : 'No messages yet. Say hello! 👋'}
            </Text>
          }
        />

        <View style={styles.composer}>
          <Pressable
            onPress={() => setAttachOpen(true)}
            disabled={uploading}
            style={styles.attachBtn}
            hitSlop={6}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={theme.colors.goldAccent} />
            ) : (
              <Ionicons name="add-circle-outline" size={26} color={theme.colors.goldAccent} />
            )}
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Type a message…"
            placeholderTextColor={theme.colors.inkLightMuted}
            multiline
            style={styles.input}
          />
          <Pressable
            onPress={handleSend}
            disabled={!draft.trim() || sendMut.isPending}
            style={[styles.sendBtn, (!draft.trim() || sendMut.isPending) && { opacity: 0.4 }]}
          >
            <Ionicons name="send" size={18} color={theme.colors.darkBg} />
          </Pressable>
        </View>

        <AppModal visible={attachOpen} onRequestClose={() => setAttachOpen(false)} animationType="fade">
          <Pressable
            style={styles.attachBackdrop}
            onPress={() => setAttachOpen(false)}
          >
            <View style={styles.attachSheet}>
              <Text style={styles.attachTitle}>Send attachment</Text>
              <Pressable style={styles.attachOption} onPress={pickPhoto}>
                <Ionicons name="image-outline" size={22} color={theme.colors.goldAccent} />
                <Text style={styles.attachOptionText}>Photo</Text>
              </Pressable>
              <Pressable style={styles.attachOption} onPress={pickVideo}>
                <Ionicons name="videocam-outline" size={22} color={theme.colors.goldAccent} />
                <Text style={styles.attachOptionText}>Video</Text>
              </Pressable>
              <Pressable style={styles.attachOption} onPress={pickDocument}>
                <Ionicons name="document-attach-outline" size={22} color={theme.colors.goldAccent} />
                <Text style={styles.attachOptionText}>Document</Text>
              </Pressable>
            </View>
          </Pressable>
        </AppModal>
      </KeyboardAvoidingView>
    );
  }

  // ---- Conversation list ----
  return (
    <View style={styles.container}>
      <View style={styles.listHeader}>
        <Ionicons name="chatbubbles-outline" size={20} color={theme.colors.goldAccent} />
        <Text style={styles.listTitle}>Messages</Text>
      </View>
      <ScrollView contentContainerStyle={styles.listContent}>
        {(conversationsQuery.data ?? []).map((conv) => (
          <Pressable
            key={conv.id}
            style={styles.convRow}
            onPress={() => setActiveId(conv.id)}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {conv.partner.fullName.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.convName}>
                {conv.partner.fullName}
              </Text>
              <Text numberOfLines={1} style={styles.convPreview}>
                {conv.lastMessage?.preview ?? conv.partner.farmhouses.join(', ') ?? ''}
              </Text>
            </View>
            {conv.lastMessage && (
              <Text style={styles.convTime}>
                {timeLabel(conv.lastMessage.createdAt)}
              </Text>
            )}
          </Pressable>
        ))}

        {newContacts.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>New chat</Text>
            {newContacts.map((c) => (
              <Pressable
                key={c.id}
                style={styles.convRow}
                disabled={openMut.isPending}
                onPress={() => openMut.mutate(c.id)}
              >
                <View style={[styles.avatar, { backgroundColor: theme.colors.darkBorder }]}>
                  <Text style={[styles.avatarText, { color: theme.colors.inkLightMuted }]}>
                    {c.fullName.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.convName}>
                    {c.fullName}
                  </Text>
                  <Text numberOfLines={1} style={styles.convPreview}>
                    {c.farmhouses.join(', ') || c.email || ''}
                  </Text>
                </View>
              </Pressable>
            ))}
          </>
        )}

        {conversationsQuery.isLoading && (
          <ActivityIndicator color={theme.colors.goldAccent} style={{ marginTop: 30 }} />
        )}
        {!conversationsQuery.isLoading &&
          (conversationsQuery.data ?? []).length === 0 &&
          newContacts.length === 0 && (
            <Text style={styles.emptyChat}>No chats yet.</Text>
          )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.darkBg },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.darkBorder,
  },
  listTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  listContent: { padding: 12, gap: 6, paddingBottom: 32 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.inkLightMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 14,
    marginBottom: 4,
    marginLeft: 4,
  },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.colors.darkCard,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: 14,
    padding: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  avatarSmallText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  convName: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  convPreview: { fontSize: 12, color: theme.colors.inkLightMuted, marginTop: 2 },
  convTime: { fontSize: 10, color: theme.colors.inkLightMuted },
  emptyChat: { color: theme.colors.inkLightMuted, textAlign: 'center', marginTop: 30, fontSize: 13 },

  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: theme.colors.darkCard,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.darkBorder,
  },
  backBtn: { padding: 4 },
  chatTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  chatSub: { fontSize: 11, color: theme.colors.inkLightMuted, marginTop: 1 },
  msgList: { padding: 14, gap: 8, paddingBottom: 20 },
  daySep: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.inkLightMuted,
    marginVertical: 8,
  },
  msgRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  msgRowMine: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '78%',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
    gap: 3,
  },
  bubbleMine: { backgroundColor: theme.colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: {
    backgroundColor: theme.colors.darkCard,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderBottomLeftRadius: 4,
  },
  bubbleSender: { fontSize: 10, fontWeight: '800', color: theme.colors.goldAccent },
  bubbleText: { fontSize: 14, color: '#FFFFFF', lineHeight: 20 },
  bubbleTime: { fontSize: 9, color: 'rgba(255,255,255,0.55)', textAlign: 'right' },
  attImage: { width: 200, height: 150, borderRadius: 10, marginTop: 4 },
  attFile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
    maxWidth: 240,
  },
  attFileText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF', flexShrink: 1 },

  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.colors.darkCard,
    borderTopWidth: 1,
    borderTopColor: theme.colors.darkBorder,
  },
  attachBtn: { paddingBottom: 4 },
  input: {
    flex: 1,
    backgroundColor: theme.colors.darkBg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    maxHeight: 110,
    color: '#FFFFFF',
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.colors.goldAccent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  attachBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  attachSheet: {
    backgroundColor: theme.colors.darkCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    gap: 6,
  },
  attachTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  attachOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  attachOptionText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
});
