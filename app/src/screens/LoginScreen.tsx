import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { c } from '../theme';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async (signUp: boolean) => {
    if (!email.trim() || !password) { setMsg('Fyll inn e-post og passord.'); return; }
    setBusy(true);
    setMsg(null);
    const { error } = signUp ? await supabase.auth.signUp({ email, password }) : await supabase.auth.signInWithPassword({ email, password });
    if (error) setMsg(error.message.includes('Invalid login') ? 'Feil e-post eller passord.' : error.message.includes('not allowed') ? 'Registrering er avslått.' : error.message);
    else if (signUp) setMsg('Konto opprettet. Hvis e-postbekreftelse er på, sjekk innboksen.');
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView style={st.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={st.h1}>Helse</Text>
      <Text style={st.sub}>Logg inn for å se Garmin-dataene dine</Text>
      <TextInput style={st.input} placeholder="E-post" placeholderTextColor={c.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={st.input} placeholder="Passord" placeholderTextColor={c.muted} secureTextEntry value={password} onChangeText={setPassword} />
      {msg ? <Text style={st.msg}>{msg}</Text> : null}
      <Pressable style={st.btn} onPress={() => submit(false)} disabled={busy}>
        {busy ? <ActivityIndicator color="#0E1116" /> : <Text style={st.btnText}>Logg inn</Text>}
      </Pressable>
      <Pressable onPress={() => submit(true)} disabled={busy}>
        <Text style={st.link}>Opprett konto</Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 24 },
  h1: { color: c.text, fontSize: 36, fontWeight: '800' },
  sub: { color: c.muted, marginBottom: 24, marginTop: 4 },
  input: { backgroundColor: c.card, color: c.text, borderRadius: 12, borderWidth: 1, borderColor: c.border, padding: 14, marginBottom: 12, fontSize: 16 },
  btn: { backgroundColor: c.accent, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#0E1116', fontWeight: '700', fontSize: 16 },
  link: { color: c.muted, textAlign: 'center', marginTop: 16 },
  msg: { color: c.danger, marginBottom: 8 },
});
