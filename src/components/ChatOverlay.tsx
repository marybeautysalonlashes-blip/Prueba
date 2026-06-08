import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, onSnapshot, addDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile } from '../useAuth';
import { gameSound } from '../audio';

interface ChatOverlayProps {
  onClose: () => void;
  currentUserProfile: UserProfile;
}

export const ChatOverlay: React.FC<ChatOverlayProps> = ({ onClose, currentUserProfile }) => {
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<{ id: string; profile: UserProfile }[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chats, setChats] = useState<{ id: string; participants: string[]; updatedAt: number }[]>([]);
  const [messages, setMessages] = useState<{ id: string; text: string; senderId: string; createdAt: number }[]>([]);
  const [newMessage, setNewMessage] = useState('');
  
  // Requests State
  const [receivedRequests, setReceivedRequests] = useState<{ id: string; senderId: string; senderUsername: string; receiverId: string; receiverUsername: string; status: string }[]>([]);
  const [sentRequests, setSentRequests] = useState<{ id: string; senderId: string; senderUsername: string; receiverId: string; receiverUsername: string; status: string }[]>([]);
  
  // User Profile Cache (to display friends' names in chat lists)
  const [userProfiles, setUserProfiles] = useState<Record<string, UserProfile>>({});

  // Slide-in animation state
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), 10);
    return () => clearTimeout(timer);
  }, []);

  const handleClose = () => {
    setIsVisible(false);
    setTimeout(onClose, 300); // Allow slide-out animation to complete
  };

  // Monitor chats in real-time
  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'chats'), where('participants', 'array-contains', auth.currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const chatsData = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
      setChats(chatsData.sort((a, b) => b.updatedAt - a.updatedAt));
    }, err => {
      handleFirestoreError(err, OperationType.LIST, 'chats');
    });
    return () => unsubscribe();
  }, []);

  // Monitor incoming requests
  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'requests'),
      where('receiverId', '==', auth.currentUser.uid),
      where('status', '==', 'PENDING')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reqs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
      setReceivedRequests(reqs);
    }, err => {
      handleFirestoreError(err, OperationType.LIST, 'requests');
    });
    return () => unsubscribe();
  }, []);

  // Monitor outgoing requests
  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'requests'),
      where('senderId', '==', auth.currentUser.uid),
      where('status', '==', 'PENDING')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reqs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
      setSentRequests(reqs);
    }, err => {
      handleFirestoreError(err, OperationType.LIST, 'requests');
    });
    return () => unsubscribe();
  }, []);

  // Dynamic user profiles lookup cache to display real names
  useEffect(() => {
    chats.forEach(chat => {
      const otherUid = chat.participants.find(p => p !== auth.currentUser?.uid);
      if (otherUid && !userProfiles[otherUid]) {
        getDoc(doc(db, 'users', otherUid)).then(snap => {
          if (snap.exists()) {
            setUserProfiles(prev => ({ ...prev, [otherUid]: snap.data() as UserProfile }));
          }
        }).catch(err => {
          console.error('Error fetching user profile:', err);
        });
      }
    });
  }, [chats, userProfiles]);

  // Messages listener
  useEffect(() => {
    if (!activeChatId) return;
    const q = query(collection(db, `chats/${activeChatId}/messages`));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgsData = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
      setMessages(msgsData.sort((a, b) => a.createdAt - b.createdAt));
    }, err => handleFirestoreError(err, OperationType.LIST, `chats/${activeChatId}/messages`));
    return () => unsubscribe();
  }, [activeChatId]);

  // Real-time prefix search or exact code search multiple users
  const doSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!search.trim()) return;
    try {
      const cleanTerm = search.trim().replace(/^#/, '');
      const isCode = /^\d{6}$/.test(cleanTerm);
      
      let q;
      if (isCode) {
        q = query(
          collection(db, 'users'),
          where('code', '==', cleanTerm)
        );
      } else {
        const searchLower = cleanTerm.toLowerCase();
        q = query(
          collection(db, 'users'),
          where('lowercase_username', '>=', searchLower),
          where('lowercase_username', '<=', searchLower + '\uf8ff')
        );
      }

      const snap = await getDocs(q);
      const results = snap.docs
        .map(d => ({ id: d.id, profile: d.data() as UserProfile }))
        .filter(u => u.id !== auth.currentUser?.uid);
      setSearchResults(results);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }
  };

  // Send request
  const sendRequest = async (targetUserId: string, targetUsername: string) => {
    if (!auth.currentUser) return;
    try {
      const reqId = `${auth.currentUser.uid}_${targetUserId}`;
      await setDoc(doc(db, 'requests', reqId), {
        senderId: auth.currentUser.uid,
        senderUsername: currentUserProfile.username,
        receiverId: targetUserId,
        receiverUsername: targetUsername,
        status: 'PENDING',
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `requests/${auth.currentUser.uid}_${targetUserId}`);
    }
  };

  // Accept request
  const acceptRequest = async (request: any) => {
    if (!auth.currentUser) return;
    try {
      // 1. Update request status to ACCEPTED
      await setDoc(doc(db, 'requests', request.id), {
        status: 'ACCEPTED',
        updatedAt: Date.now()
      }, { merge: true });

      // 2. Create/Verify the chat room
      const chatId = [request.senderId, request.receiverId].sort().join('_');
      await setDoc(doc(db, 'chats', chatId), {
        participants: [request.senderId, request.receiverId],
        updatedAt: Date.now()
      });
      
      // Automatically navigate to the chat room
      setActiveChatId(chatId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `requests/${request.id}`);
    }
  };

  // Reject / Cancel Request
  const rejectRequest = async (requestId: string) => {
    try {
      await setDoc(doc(db, 'requests', requestId), {
        status: 'REJECTED',
        updatedAt: Date.now()
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `requests/${requestId}`);
    }
  };
  
  // Real-time automatic auto-acceptance of party invitations when user already accepted
  useEffect(() => {
    if (!activeChatId || !auth.currentUser || !currentUserProfile) return;
    if (messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    if (lastMsg && lastMsg.text === '[PARTY_INVITE_ACCEPTED]' && lastMsg.senderId !== auth.currentUser.uid) {
      if (currentUserProfile.partyId !== activeChatId) {
        setDoc(doc(db, 'users', auth.currentUser.uid), {
          partyId: activeChatId,
          isPartySync: true,
          updatedAt: Date.now()
        }, { merge: true }).catch(err => {
          console.error("Error setting partyId automatically:", err);
        });
      }
    }
  }, [messages, activeChatId, currentUserProfile]);

  const sendPartyInvite = async () => {
    if (!activeChatId || !auth.currentUser) return;
    try {
      await addDoc(collection(db, `chats/${activeChatId}/messages`), {
        text: '[PARTY_INVITE]',
        senderId: auth.currentUser.uid,
        createdAt: Date.now()
      });
      // Set our own partyId as activeChatId immediately
      await setDoc(doc(db, 'users', auth.currentUser.uid), {
        partyId: activeChatId,
        isPartySync: true,
        updatedAt: Date.now()
      }, { merge: true });
      
      await setDoc(doc(db, `chats/${activeChatId}`), {
        updatedAt: Date.now()
      }, { merge: true });
      
      gameSound.playCoin();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${activeChatId}/messages`);
    }
  };

  const acceptPartyInvite = async () => {
    if (!activeChatId || !auth.currentUser) return;
    try {
      await setDoc(doc(db, 'users', auth.currentUser.uid), {
        partyId: activeChatId,
        isPartySync: true,
        updatedAt: Date.now()
      }, { merge: true });
      
      await addDoc(collection(db, `chats/${activeChatId}/messages`), {
        text: '[PARTY_INVITE_ACCEPTED]',
        senderId: auth.currentUser.uid,
        createdAt: Date.now()
      });
      
      await setDoc(doc(db, `chats/${activeChatId}`), {
        updatedAt: Date.now()
      }, { merge: true });
      
      gameSound.playLevelUp();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${auth.currentUser.uid}`);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChatId || !auth.currentUser) return;
    const msg = newMessage;
    setNewMessage('');
    try {
      await addDoc(collection(db, `chats/${activeChatId}/messages`), {
        text: msg,
        senderId: auth.currentUser.uid,
        createdAt: Date.now()
      });
      await setDoc(doc(db, `chats/${activeChatId}`), {
        updatedAt: Date.now()
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${activeChatId}/messages`);
    }
  };

  // Get active other chatter profile name
  const getActiveChatPartnerName = () => {
    if (!activeChatId || !auth.currentUser) return 'Chat';
    const participants = activeChatId.split('_');
    const otherUid = participants.find(p => p !== auth.currentUser?.uid);
    if (!otherUid) return 'Chat';
    return userProfiles[otherUid]?.username || otherUid.slice(0, 8);
  };

  return (
    <div className={`absolute inset-0 z-50 bg-zinc-950 flex flex-col transition-all duration-300 transform ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0'} select-auto`}>
      <header className="p-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-900 pointer-events-auto">
        <h2 className="text-sm sm:text-base font-press-start text-blue-400">
          {activeChatId ? `CHAT CON: ${getActiveChatPartnerName().toUpperCase()}` : 'MENSAJERÍA DE GUILD'}
        </h2>
        {activeChatId && (
          <div className="flex items-center gap-2 mr-auto ml-4">
            <button onClick={() => setActiveChatId(null)} className="text-zinc-400 hover:text-white font-mono underline text-xs cursor-pointer">Volver</button>
            <button 
              onClick={sendPartyInvite}
              className="bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 font-bold px-3 py-1.5 rounded text-[10px] uppercase font-press-start text-black active:scale-95 transition-all flex items-center gap-1 cursor-pointer shadow-md shadow-yellow-900/10"
              title="Invitar a tu party"
            >
              👑 Party Invite
            </button>
          </div>
        )}
        <button
          onClick={handleClose}
          className="w-8 h-8 flex flex-col items-center justify-center bg-red-950 hover:bg-red-900 border border-red-800 rounded font-bold text-red-500 hover:text-white cursor-pointer transition-all shrink-0"
          title="Cerrar Chat"
        >
          ✕
        </button>
      </header>
      
      {!activeChatId ? (
        <>
          {/* User Search Bar */}
          <div className="p-4 bg-zinc-900/50 border-b border-zinc-800 pointer-events-auto">
            <form onSubmit={doSearch} className="relative max-w-md mx-auto flex gap-2">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">🔍</span>
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por username o código (ej. #123456)..."
                className="w-full bg-zinc-950 border border-zinc-700 rounded-full py-2 pl-10 pr-4 text-sm font-mono text-zinc-300 focus:outline-none focus:border-blue-500 placeholder-zinc-600"
              />
              <button type="submit" className="bg-blue-600 hover:bg-blue-500 px-5 rounded-full font-bold font-mono text-white text-xs whitespace-nowrap">BUSCAR</button>
            </form>
            <div className="text-center mt-2.5">
              <span className="text-xs font-mono text-zinc-400">
                Tu código de caballero: <span className="text-yellow-500 font-bold font-mono">#{currentUserProfile.code}</span>
              </span>
            </div>
            
            {/* Search Results */}
            {searchResults.length > 0 && (
              <div className="max-w-md mx-auto mt-4 bg-zinc-900/90 border border-zinc-800 p-3 rounded-xl space-y-2 max-h-48 overflow-y-auto">
                <p className="text-xs text-zinc-500 font-mono font-bold uppercase tracking-wider">Caballeros encontrados:</p>
                {searchResults.map(res => {
                  // check relation
                  const alreadyFriend = chats.some(c => c.participants.includes(res.id));
                  const isSentPending = sentRequests.some(r => r.receiverId === res.id);
                  const incomingReq = receivedRequests.find(r => r.senderId === res.id);
                  
                  return (
                     <div key={res.id} className="flex justify-between items-center bg-zinc-950 px-3 py-2 border border-zinc-800 rounded">
                        <div className="flex flex-col font-mono text-left">
                          <span className="text-yellow-500 font-bold text-sm">⚡ {res.profile.username}</span>
                          <span className="text-[10px] text-zinc-500 font-bold">CÓDIGO: #{res.profile.code}</span>
                        </div>
                        
                        {alreadyFriend ? (
                          <button
                            onClick={() => {
                              const chatId = [auth.currentUser?.uid, res.id].sort().join('_');
                              setActiveChatId(chatId);
                              setSearchResults([]);
                              setSearch('');
                            }}
                            className="bg-blue-600 hover:bg-blue-500 px-3 py-1 rounded text-xs text-white font-mono"
                          >
                            Abrir Chat
                          </button>
                        ) : isSentPending ? (
                          <span className="text-zinc-500 text-xs font-mono">Pendiente...</span>
                        ) : incomingReq ? (
                          <div className="flex gap-1">
                            <button
                              onClick={() => acceptRequest(incomingReq)}
                              className="bg-emerald-600 hover:bg-emerald-500 px-2 py-0.5 rounded text-[10px] text-white font-mono"
                            >
                              ✓ Aceptar
                            </button>
                            <button
                              onClick={() => rejectRequest(incomingReq.id)}
                              className="bg-red-900 hover:bg-red-800 px-2 py-0.5 rounded text-[10px] text-zinc-300 font-mono"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => sendRequest(res.id, res.profile.username)}
                            className="bg-amber-600 hover:bg-amber-500 px-3 py-1 rounded text-xs text-white font-mono"
                          >
                            Pedir Amistad
                          </button>
                        )}
                     </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 bg-zinc-950 flex flex-col md:flex-row gap-4">
            
            {/* Active Connected Chats */}
            <div className="flex-1 flex flex-col gap-2">
               <h3 className="text-xs font-press-start text-zinc-500 uppercase tracking-widest mb-2">TUS CONVERSACIONES</h3>
               {chats.length === 0 ? (
                 <div className="my-8 text-center bg-zinc-900/30 p-8 border border-zinc-900 rounded-2xl flex-1 flex flex-col items-center justify-center">
                   <p className="text-sm font-mono text-zinc-600 uppercase font-bold tracking-widest">Sin Chats Activos</p>
                   <p className="text-xs font-mono text-zinc-700 mt-2 max-w-sm text-center">
                     Para chatear, debes enviar una solicitud de amistad buscando el username de tu amigo arriba. Cuando acepte, aparecerá aquí.
                   </p>
                 </div>
               ) : (
                 <div className="space-y-2">
                   {chats.map(c => {
                     const otherUid = c.participants.find(p => p !== auth.currentUser?.uid);
                     const chatterName = otherUid ? (userProfiles[otherUid]?.username || 'Cargando...') : 'Oponente';
                     return (
                       <button
                         key={c.id}
                         onClick={() => setActiveChatId(c.id)}
                         className="w-full bg-zinc-900/60 border border-zinc-800 p-4 rounded-xl text-left hover:border-blue-500 hover:bg-zinc-900 transition-all flex justify-between items-center"
                       >
                         <div>
                           <p className="font-mono font-bold text-yellow-500">⚡ {chatterName} {otherUid && userProfiles[otherUid] ? `#${userProfiles[otherUid].code}` : ''}</p>
                           <p className="text-xs text-zinc-500 font-mono mt-1">Conectado • Ver Chat</p>
                         </div>
                         <span className="text-blue-400">💬</span>
                       </button>
                     );
                   })}
                 </div>
               )}
            </div>

            {/* Pending Requests Column */}
            <div className="w-full md:w-80 flex flex-col gap-3 shrink-0 border-t md:border-t-0 md:border-l border-zinc-800 pt-4 md:pt-0 md:pl-4">
               <h3 className="text-xs font-press-start text-zinc-500 uppercase tracking-widest mb-1">SOLICITUDES</h3>
               
               {/* Incoming */}
               <div className="space-y-2">
                 <p className="text-[10px] font-mono text-zinc-500 font-bold uppercase tracking-wider">RECIBIDAS ({receivedRequests.length})</p>
                 {receivedRequests.length === 0 ? (
                   <p className="text-xs font-mono text-zinc-700 italic">No tienes peticiones pendientes</p>
                 ) : (
                   receivedRequests.map(req => (
                     <div key={req.id} className="bg-zinc-900 p-3 rounded-lg border border-zinc-800 flex flex-col gap-2">
                       <span className="font-mono text-yellow-500 font-bold text-sm">⚡ {req.senderUsername}</span>
                       <div className="flex gap-2">
                         <button
                           onClick={() => acceptRequest(req)}
                           className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs py-1 rounded font-bold"
                         >
                           Aceptar
                         </button>
                         <button
                           onClick={() => rejectRequest(req.id)}
                           className="bg-zinc-800 hover:bg-zinc-700 text-zinc-400 font-mono text-xs px-2.5 py-1 rounded"
                         >
                           ✕
                         </button>
                       </div>
                     </div>
                   ))
                 )}
               </div>

               {/* Outgoing */}
               <div className="space-y-2 mt-2">
                 <p className="text-[10px] font-mono text-zinc-500 font-bold uppercase tracking-wider">ENVIADAS ({sentRequests.length})</p>
                 {sentRequests.length === 0 ? (
                   <p className="text-xs font-mono text-zinc-700 italic">No tienes peticiones enviadas</p>
                 ) : (
                   sentRequests.map(req => (
                     <div key={req.id} className="bg-zinc-950 p-2.5 rounded border border-zinc-900 flex justify-between items-center">
                       <span className="font-mono text-zinc-400 text-xs">⚡ {req.receiverUsername}</span>
                       <button
                         onClick={() => rejectRequest(req.id)}
                         className="text-[10px] text-red-500 hover:text-red-400 font-mono hover:underline"
                       >
                         Cancelar
                       </button>
                     </div>
                   ))
                 )}
               </div>

            </div>

          </div>
        </>
      ) : (
        /* Inside active conversation */
        <div className="flex-1 flex flex-col bg-zinc-950 relative overflow-hidden">
           <div className="flex-1 overflow-y-auto p-4 space-y-3 pb-24">
             {messages.length === 0 ? (
               <div className="my-auto text-center py-12">
                 <p className="text-zinc-600 max-w-sm font-mono text-xs mx-auto">
                   Se ha entablado la comunicación. ¡Estás conectado de manera segura! Comienza la conversación de caballeros.
                 </p>
               </div>
             ) : (
               messages.map(m => {
                 const isMe = m.senderId === auth.currentUser?.uid;
                 return (
                   <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] rounded px-4 py-2 font-mono text-sm ${isMe ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-300'}`}>
                        {m.text === '[PARTY_INVITE]' ? (
                          <div className="text-left py-1 max-w-sm">
                            <p className="font-bold text-yellow-500 mb-1 text-[10px] tracking-wide font-press-start uppercase">👑 Invitación de Party</p>
                            {isMe ? (
                              <p className="text-xs text-zinc-300 leading-tight">Has enviado una invitación de party. Tu compañero podrá posicionarse a tu lado en el lobby una vez que acepte.</p>
                            ) : (
                              <div>
                                <p className="text-xs text-zinc-300 mb-2 leading-tight">¡Te invitan a formar una party de Fortnite en el Castillo! Al aceptar, verán sus personajes lado a lado en el lobby principal.</p>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    acceptPartyInvite();
                                  }}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded text-[8px] uppercase font-press-start active:scale-95 transition-all cursor-pointer font-bold"
                                >
                                  ✓ Aceptar
                                </button>
                              </div>
                            )}
                          </div>
                        ) : m.text === '[PARTY_INVITE_ACCEPTED]' ? (
                          <div className="text-center py-1 max-w-sm">
                            <p className="font-bold text-emerald-400 mb-1 text-[10px] tracking-wide font-press-start uppercase">🎉 Party Vinculada</p>
                            <p className="text-xs text-zinc-300 leading-tight">
                              {isMe 
                                ? "¡Aceptaste la invitación! Tu caballero se encuentra posicionado al lado de tu amigo en las placas del lobby del castillo."
                                : "¡Tu amigo aceptó la invitación de party! Ambos se encuentran en las placas del lobby del castillo."
                              }
                            </p>
                          </div>
                        ) : (
                          m.text
                        )}
                      </div>
                   </div>
                 )
               })
             )}
           </div>
           
           <form onSubmit={sendMessage} className="absolute bottom-0 left-0 right-0 p-4 bg-zinc-900 border-t border-zinc-800 flex gap-2">
              <input
                type="text"
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                placeholder="Escribe un mensaje de batalla..."
                className="flex-1 bg-zinc-950 border border-zinc-700 rounded py-2 px-4 text-sm font-mono text-zinc-300 focus:outline-none focus:border-blue-500"
              />
              <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 px-6 font-bold rounded text-white text-xs font-mono uppercase tracking-wider">Enviar</button>
           </form>
        </div>
      )}
    </div>
  );
};
