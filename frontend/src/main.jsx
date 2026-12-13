import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './style.css'

class ErrorBoundary extends React.Component {
constructor(props) {
super(props)
this.state = { error: null }
}

static getDerivedStateFromError(error) {
return { error: error.message }
}

render() {
if (this.state.error) {
return (
<pre style={{ padding: 20, color: 'red', whiteSpace: 'pre-wrap' }}>
App Error: {this.state.error}
</pre>
)
}

return this.props.children

}
}

createRoot(document.getElementById('root')).render(
<ErrorBoundary>
<App />
</ErrorBoundary>
)
