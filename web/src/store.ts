import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'

type ReceiptDraft = { reference: string; amounts: Record<string, string> }
const empty: ReceiptDraft = { reference: '', amounts: {} }
const draft = createSlice({
  name: 'receipt',
  initialState: empty,
  reducers: {
    reset: () => empty,
    reference(state, action: PayloadAction<string>) {
      state.reference = action.payload
    },
    amount(state, action: PayloadAction<{ id: string; value: string }>) {
      state.amounts[action.payload.id] = action.payload.value
    },
  },
})
export const receipt = draft.actions
export const store = configureStore({ reducer: { receipt: draft.reducer } })
export type RootState = ReturnType<typeof store.getState>
