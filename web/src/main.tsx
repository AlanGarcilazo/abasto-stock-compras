import ReactDOM from 'react-dom/client'
import { Provider } from 'react-redux'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import '@fontsource-variable/dm-sans'
import { store } from './store'
import App from './App'
import './style.css'

const theme = createTheme({
  palette: { primary: { main: '#275647' }, background: { paper: '#fdfef9' } },
  typography: { fontFamily: '"DM Sans Variable", "Segoe UI", sans-serif' },
  shape: { borderRadius: 10 },
  components: { MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 680 } } } },
})
ReactDOM.createRoot(document.getElementById('root')!).render(
  <Provider store={store}>
    <ThemeProvider theme={theme}>
      <App />
    </ThemeProvider>
  </Provider>,
)
